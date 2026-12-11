import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { checkUrl } from '../net/url-guard';
import type { Storage } from '../storage';
import { getBrowser, newCaptureContext, settle, type CaptureBrowser } from './capture';

const run = promisify(execFile);

/**
 * Interaction videos (P4-03, section 21 step 2): short clips of menus, toggles, tabs, dialogs and
 * accordions. One recorded page load per page; each interaction is cut into its own MP4 and WebM.
 * Only elements that cannot navigate, submit, buy or sign in are touched (D-engine-16).
 */

export type InteractionKind = 'toggle' | 'menu' | 'tabs' | 'modal' | 'accordion';

/** What the in-page scan reports for one candidate element. */
export interface RawCandidate {
  index: number;
  kind: InteractionKind;
  tag: string;
  text: string;
  href: string | null;
  type: string | null;
  inForm: boolean;
  /** Document y of the element's top, CSS px. */
  y: number;
  w: number;
  h: number;
}

export const VIDEO_LIMITS = { maxBytes: 2 * 1024 * 1024, maxSeconds: 8, perPage: 3 };

const RISKY =
  /\b(buy|pay|purchase|order|checkout|subscribe|upgrade|sign|log ?in|log ?out|register|join|delete|remove|cancel|download|install|book|donate|start|try|get started|contact|demo|apply|submit|send|accept|reject|agree|allow)\b/i;

/** True when touching the element can only change in-page state. */
export function isSafeCandidate(c: RawCandidate): boolean {
  if (c.href && !/^(#|javascript:void)/i.test(c.href)) return false;
  if (c.type === 'submit' || (c.inForm && c.type !== 'button')) return false;
  // A summary only opens its details element, whatever it says.
  if (c.tag !== 'summary' && RISKY.test(c.text)) return false;
  if (c.w < 16 || c.h < 16 || c.h > 240) return false;
  return true;
}

const KIND_ORDER: InteractionKind[] = ['toggle', 'tabs', 'menu', 'modal', 'accordion'];

/** One target per kind, in kind order, nearest the top first, at most `max`. */
export function pickInteractions(
  cands: RawCandidate[],
  max = VIDEO_LIMITS.perPage,
): RawCandidate[] {
  const out: RawCandidate[] = [];
  for (const kind of KIND_ORDER) {
    const best = cands
      .filter((c) => c.kind === kind && isSafeCandidate(c))
      .sort((a, b) => a.y - b.y)[0];
    if (best) out.push(best);
    if (out.length >= max) break;
  }
  return out;
}

/** Runs in the page: tags candidates with data-onepress-ix and describes them. */
const SCAN_SCRIPT = `(() => {
  const seen = new Set();
  const out = [];
  const add = (el, kind) => {
    if (seen.has(el) || out.length >= 60) return;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    if (!r.width || !r.height || s.visibility === 'hidden' || s.display === 'none') return;
    if (r.top + scrollY > 4000) return;
    seen.add(el);
    el.setAttribute('data-onepress-ix', String(out.length));
    const a = el.closest('a[href]');
    out.push({
      index: out.length,
      kind,
      tag: el.tagName.toLowerCase(),
      text: (el.innerText || el.getAttribute('aria-label') || el.value || '').replace(/\\s+/g, ' ').trim().slice(0, 80),
      href: a ? a.getAttribute('href') : null,
      type: el.getAttribute('type'),
      inForm: !!el.closest('form'),
      y: Math.round(r.top + scrollY),
      w: Math.round(r.width),
      h: Math.round(r.height),
    });
  };
  const q = (sel, kind) => document.querySelectorAll(sel).forEach((el) => add(el, kind));
  q('[role="switch"], button[aria-pressed]', 'toggle');
  document.querySelectorAll('button, [role="radio"], label').forEach((el) => {
    if (/^(monthly|yearly|annual(ly)?|billed (monthly|yearly|annually))$/i.test((el.innerText || '').trim())) add(el, 'toggle');
  });
  q('[role="tab"][aria-selected="false"]', 'tabs');
  q('[aria-haspopup="dialog"]', 'modal');
  q('nav [aria-haspopup="menu"], nav [aria-haspopup="true"], header [aria-haspopup], nav button[aria-expanded="false"], header button[aria-expanded="false"]', 'menu');
  q('details:not([open]) > summary, main button[aria-expanded="false"]', 'accordion');
  return out;
})()`;

export interface InteractionClip {
  kind: InteractionKind;
  label: string;
  mp4: string;
  webm: string;
  poster: string;
  durationMs: number;
  bytes: number;
}

export interface RecordOptions {
  keyBase: string;
  storage: Storage;
  browser?: CaptureBrowser;
  ffmpeg?: string;
  max?: number;
  log?: (m: string) => void;
}

let ffmpegChecked: Promise<string | null> | null = null;
/** The ffmpeg binary, or null when it is missing (videos are then skipped with a reason). */
export function findFfmpeg(bin = process.env.FFMPEG_PATH || 'ffmpeg'): Promise<string | null> {
  ffmpegChecked ??= run(bin, ['-version'])
    .then(() => bin)
    .catch(() => null);
  return ffmpegChecked;
}

const SIZE = { width: 1280, height: 800 };

/** Record up to `max` interactions on one page and store each as MP4, WebM and a poster frame. */
export async function recordInteractions(
  url: string,
  opts: RecordOptions,
): Promise<InteractionClip[]> {
  const log = opts.log ?? (() => undefined);
  const ffmpeg = opts.ffmpeg ?? (await findFfmpeg());
  if (!ffmpeg) {
    log('videos skipped: ffmpeg not found');
    return [];
  }
  const cb = opts.browser ?? (await getBrowser());
  const checked = await checkUrl(url, cb.guard);
  if (!checked.ok) throw new Error(`blocked: ${checked.reason}`);

  const dir = await mkdtemp(path.join(os.tmpdir(), '1press-ix-'));
  const segments: { c: RawCandidate; start: number; end: number }[] = [];
  let videoPath: string | null = null;
  try {
    const context = await newCaptureContext(cb, {
      viewport: SIZE,
      reducedMotion: 'no-preference',
      recordVideo: { dir, size: SIZE },
    });
    try {
      const page = await context.newPage();
      const t0 = Date.now();
      let loaded = false;
      // After load, any main-frame navigation is refused: interactions stay on this page.
      await page.route('**/*', (route) =>
        loaded &&
        route.request().isNavigationRequest() &&
        route.request().frame() === page.mainFrame()
          ? route.abort()
          : route.fallback(),
      );
      await page.goto(checked.url.href, { waitUntil: 'domcontentloaded', timeout: 30_000 });
      await settle(page);
      loaded = true;
      const found = (await page.evaluate(SCAN_SCRIPT)) as RawCandidate[];
      const picked = pickInteractions(found, opts.max);
      log(
        `${url}: ${found.length} interactive candidates, recording ${picked.map((c) => c.kind).join(', ') || 'none'}`,
      );
      for (const c of picked) {
        const el = page.locator(`[data-onepress-ix="${c.index}"]`);
        try {
          await el.scrollIntoViewIfNeeded({ timeout: 3000 });
          await page.waitForTimeout(400);
          const start = Date.now() - t0 - 300;
          await el.hover({ timeout: 2000 });
          await page.waitForTimeout(300);
          await el.click({ timeout: 2000, noWaitAfter: true });
          await page.waitForTimeout(1600);
          // Put the page back: toggles and tabs click again, overlays close with Escape.
          if (c.kind === 'toggle' || c.kind === 'accordion')
            await el.click({ timeout: 2000, noWaitAfter: true });
          else await page.keyboard.press('Escape');
          await page.waitForTimeout(900);
          segments.push({ c, start: Math.max(0, start), end: Date.now() - t0 });
        } catch (e) {
          log(
            `interaction ${c.kind} "${c.text}" skipped: ${e instanceof Error ? e.message.split('\n')[0] : e}`,
          );
        }
      }
      videoPath = (await page.video()?.path()) ?? null;
    } finally {
      await context.close().catch(() => {});
    }
    if (!videoPath || !segments.length) return [];

    const clips: InteractionClip[] = [];
    for (const [i, s] of segments.entries()) {
      const secs = Math.min((s.end - s.start) / 1000, VIDEO_LIMITS.maxSeconds - 0.5);
      const base = path.join(dir, `clip-${i}`);
      const enc = await encodeClip(ffmpeg, videoPath, s.start / 1000, secs, base);
      if (!enc) {
        log(`interaction ${s.c.kind} dropped: over ${VIDEO_LIMITS.maxBytes} bytes`);
        continue;
      }
      const name = `${opts.keyBase}/ix-${i}-${s.c.kind}`;
      const [mp4, webm, poster] = await Promise.all([
        opts.storage.put(`${name}.mp4`, await readFile(enc.mp4), 'video/mp4'),
        opts.storage.put(`${name}.webm`, await readFile(enc.webm), 'video/webm'),
        opts.storage.put(
          `${name}.webp`,
          await sharp(await readFile(enc.poster))
            .webp({ quality: 80 })
            .toBuffer(),
          'image/webp',
        ),
      ]);
      clips.push({
        kind: s.c.kind,
        label: s.c.text || s.c.kind,
        mp4,
        webm,
        poster,
        durationMs: Math.round(secs * 1000),
        bytes: enc.bytes,
      });
    }
    return clips;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Cut and encode one clip; retries smaller when over the size limit. Null if it never fits. */
async function encodeClip(
  ffmpeg: string,
  input: string,
  start: number,
  secs: number,
  base: string,
): Promise<{ mp4: string; webm: string; poster: string; bytes: number } | null> {
  for (const [width, crf] of [
    [1280, 30],
    [960, 34],
  ] as const) {
    const common = [
      '-y',
      '-loglevel',
      'error',
      '-ss',
      start.toFixed(2),
      '-i',
      input,
      '-t',
      secs.toFixed(2),
      '-an',
    ];
    const vf = ['-vf', `scale=${width}:-2,fps=24`];
    await run(ffmpeg, [
      ...common,
      ...vf,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      String(crf),
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      `${base}.mp4`,
    ]);
    await run(ffmpeg, [
      ...common,
      ...vf,
      '-c:v',
      'libvpx-vp9',
      '-b:v',
      '0',
      '-crf',
      String(crf + 12),
      '-deadline',
      'realtime',
      '-cpu-used',
      '8',
      `${base}.webm`,
    ]);
    const bytes = Math.max((await stat(`${base}.mp4`)).size, (await stat(`${base}.webm`)).size);
    if (bytes <= VIDEO_LIMITS.maxBytes) {
      await run(ffmpeg, [
        '-y',
        '-loglevel',
        'error',
        '-ss',
        (start + Math.min(1, secs / 2)).toFixed(2),
        '-i',
        input,
        '-frames:v',
        '1',
        `${base}.png`,
      ]);
      return { mp4: `${base}.mp4`, webm: `${base}.webm`, poster: `${base}.png`, bytes };
    }
  }
  return null;
}

/** Probe a stored clip's duration in seconds (tests and the admin dashboard). */
export async function probeSeconds(ffmpeg: string, file: string): Promise<number> {
  const probe = ffmpeg.replace(/ffmpeg$/, 'ffprobe');
  const { stdout } = await run(probe, [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'csv=p=0',
    file,
  ]);
  return Number(stdout.trim());
}
