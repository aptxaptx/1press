/**
 * Press capture (P2-03): sandboxed Playwright chromium. One shared browser; each job gets a
 * fresh context with no storage, no downloads and service workers blocked. Every request the
 * page makes is re-checked against the URL safety rules and fetched by us without following
 * redirects, so each redirect hop is checked too (section 32).
 *
 * The in-page scripts are plain JS strings so bundlers cannot inject helpers into them.
 */
import { chromium, type Browser, type BrowserContext, type Page, type Route } from 'playwright';
import sharp from 'sharp';
import type { PageSample } from '@1press/taste/sample';
import type { DomSnapshot } from './outline';
import { assertSafeUrl, createRequestGuard, UnsafeUrlError, type Lookup } from './safe-url';

export const CAPTURE_LIMITS = {
  totalMs: 15_000,
  navigationMs: 10_000,
  maxRequests: 250,
  maxBytes: 25 * 1024 * 1024,
  desktop: { width: 1440, height: 900, maxHeight: 4000 },
  mobile: { width: 390, height: 844, maxHeight: 3000 },
};

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 1pressBot/1.0';

let browserPromise: Promise<Browser> | null = null;

export function getBrowser(): Promise<Browser> {
  if (!browserPromise) {
    browserPromise = chromium
      .launch({ headless: true, args: ['--disable-dev-shm-usage', '--no-first-run'] })
      .then((b) => {
        b.on('disconnected', () => {
          browserPromise = null;
        });
        return b;
      });
    browserPromise.catch(() => {
      browserPromise = null;
    });
  }
  return browserPromise;
}

export async function closeBrowser(): Promise<void> {
  const p = browserPromise;
  browserPromise = null;
  if (p) await (await p).close().catch(() => undefined);
}

export class CaptureError extends Error {
  constructor(
    message: string,
    readonly friendly: string,
  ) {
    super(message);
    this.name = 'CaptureError';
  }
}

async function newSandboxContext(
  viewport: { width: number; height: number },
  scheme: 'light' | 'dark' = 'light',
): Promise<BrowserContext> {
  const browser = await getBrowser();
  return browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    userAgent: USER_AGENT,
    acceptDownloads: false,
    serviceWorkers: 'block',
    javaScriptEnabled: true,
    colorScheme: scheme,
    reducedMotion: 'reduce',
    locale: 'en-US',
  });
}

/** Route every request through the safety guard; fetch it ourselves without following redirects. */
async function guardContext(context: BrowserContext, lookup?: Lookup) {
  const allowed = createRequestGuard(lookup);
  const stats = { requests: 0, bytes: 0, blocked: 0 };
  await context.route('**/*', async (route: Route) => {
    const req = route.request();
    const url = req.url();
    const type = req.resourceType();
    if (url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
    if (['media', 'websocket', 'eventsource', 'manifest', 'texttrack', 'ping'].includes(type)) {
      return route.abort('blockedbyclient');
    }
    stats.requests++;
    if (stats.requests > CAPTURE_LIMITS.maxRequests || stats.bytes > CAPTURE_LIMITS.maxBytes) {
      return route.abort('blockedbyclient');
    }
    if (!(await allowed(url))) {
      stats.blocked++;
      return route.abort('blockedbyclient');
    }
    try {
      const res = await route.fetch({ maxRedirects: 0, timeout: CAPTURE_LIMITS.navigationMs });
      const body = await res.body();
      stats.bytes += body.length;
      if (stats.bytes > CAPTURE_LIMITS.maxBytes) return route.abort('blockedbyclient');
      await route.fulfill({ response: res, body });
    } catch {
      await route.abort('failed').catch(() => undefined);
    }
  });
  return stats;
}

/** In-page: the PageSample (see packages/taste/src/sample.ts for field semantics). */
const SAMPLE_SCRIPT = `(() => {
  const MAX = 1500;
  const SKIP = new Set(['SCRIPT','STYLE','NOSCRIPT','TEMPLATE','HEAD','META','LINK','BR','WBR']);
  const parse = (c) => { const m = c && c.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const px = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
  const sx = window.scrollX, sy = window.scrollY;
  const bgCache = new Map();
  const effectiveBg = (el) => {
    let cur = el;
    const chain = [];
    while (cur && cur.nodeType === 1) {
      if (bgCache.has(cur)) { const v = bgCache.get(cur); chain.forEach((c) => bgCache.set(c, v)); return v; }
      chain.push(cur);
      const c = parse(getComputedStyle(cur).backgroundColor);
      if (c && c.a >= 0.95) { const v = 'rgb(' + c.r + ', ' + c.g + ', ' + c.b + ')'; chain.forEach((x) => bgCache.set(x, v)); return v; }
      cur = cur.parentElement;
    }
    const v = 'rgb(255, 255, 255)';
    chain.forEach((x) => bgCache.set(x, v));
    return v;
  };
  const isInteractive = (el) => {
    const tag = el.tagName;
    if (tag === 'A' && el.hasAttribute('href')) return true;
    if (['BUTTON','INPUT','SELECT','TEXTAREA','SUMMARY'].includes(tag)) return true;
    const role = el.getAttribute('role');
    if (role && /^(button|link|tab|menuitem|checkbox|switch|radio|option)$/.test(role)) return true;
    const ti = el.getAttribute('tabindex');
    return ti !== null && Number(ti) >= 0;
  };
  const ownText = (el) => { for (const n of el.childNodes) { if (n.nodeType === 3 && n.textContent.trim()) return true; } return false; };
  const elements = [];
  const all = document.body ? document.body.querySelectorAll('*') : [];
  for (const el of all) {
    if (elements.length >= MAX) break;
    if (SKIP.has(el.tagName)) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue;
    const interactive = isInteractive(el);
    let text = '';
    if (ownText(el) || (interactive && el.innerText)) text = (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 200);
    const lh = cs.lineHeight === 'normal' ? null : px(cs.lineHeight);
    const ls = cs.letterSpacing === 'normal' ? null : px(cs.letterSpacing);
    const gap = cs.rowGap && cs.rowGap !== 'normal' ? px(cs.rowGap) : null;
    const effects = [cs.filter !== 'none' ? 'filter:' + cs.filter : '', cs.backdropFilter && cs.backdropFilter !== 'none' ? 'backdrop:' + cs.backdropFilter : '', cs.textShadow !== 'none' ? 'text-shadow:' + cs.textShadow : ''].filter(Boolean).join(';');
    elements.push({
      tag: el.tagName.toLowerCase(), text,
      box: { x: Math.round(r.left + sx), y: Math.round(r.top + sy), w: Math.round(r.width), h: Math.round(r.height) },
      fontFamily: cs.fontFamily, fontSize: px(cs.fontSize), fontWeight: Number(cs.fontWeight) || 400,
      lineHeight: lh, letterSpacing: ls, textTransform: cs.textTransform,
      color: cs.color, backgroundColor: cs.backgroundColor, effectiveBackground: effectiveBg(el),
      backgroundImage: cs.backgroundImage === 'none' ? 'none' : cs.backgroundImage.slice(0, 200),
      borderRadius: px(cs.borderTopLeftRadius), boxShadow: cs.boxShadow,
      margin: [px(cs.marginTop), px(cs.marginRight), px(cs.marginBottom), px(cs.marginLeft)],
      padding: [px(cs.paddingTop), px(cs.paddingRight), px(cs.paddingBottom), px(cs.paddingLeft)],
      gap, interactive, role: el.getAttribute('role'), effects,
    });
  }
  const headings = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')]
    .filter((h) => h.getBoundingClientRect().height > 0)
    .map((h) => ({ level: Number(h.tagName[1]), text: (h.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 200) }));
  const rootVars = {};
  const rootStyle = getComputedStyle(document.documentElement);
  let count = 0;
  for (const sheet of document.styleSheets) {
    let rules; try { rules = sheet.cssRules; } catch { continue; }
    for (const rule of rules) {
      if (!rule.style || !/^(:root|html)$/.test((rule.selectorText || '').trim())) continue;
      for (const prop of rule.style) {
        if (prop.startsWith('--') && count < 200) { rootVars[prop] = rootStyle.getPropertyValue(prop).trim(); count++; }
      }
    }
  }
  const bodyBg = parse(effectiveBg(document.body || document.documentElement));
  const lum = bodyBg ? (0.2126 * bodyBg.r + 0.7152 * bodyBg.g + 0.0722 * bodyBg.b) / 255 : 1;
  return {
    url: location.href, title: document.title || '',
    viewport: { width: innerWidth, height: innerHeight },
    theme: lum < 0.4 ? 'dark' : 'light',
    elements, headings,
    text: (document.body ? document.body.innerText : '').replace(/\\s+/g, ' ').trim().slice(0, 20000),
    focusVisible: null, rootVars,
  };
})()`;

/** In-page: the DOM snapshot for outline extraction (see outline.ts SnapNode). */
const SNAPSHOT_SCRIPT = `(() => {
  const SKIP = new Set(['SCRIPT','STYLE','NOSCRIPT','TEMPLATE','HEAD','META','LINK']);
  let budget = 4000;
  const opaque = (c) => { const m = c && c.match(/rgba?\\(([^)]+)\\)/); if (!m) return false; const p = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return p.length < 4 || p[3] >= 0.9; };
  const visit = (node) => {
    if (budget-- <= 0) return null;
    if (node.nodeType === 3) { const x = node.textContent.replace(/\\s+/g, ' '); return x.trim() ? { t: '#text', x } : null; }
    if (node.nodeType !== 1 || SKIP.has(node.tagName)) return null;
    const el = node;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return null;
    const r = el.getBoundingClientRect();
    const t = el.tagName.toLowerCase();
    const clipped = cs.position === 'absolute' && r.width <= 1 && r.height <= 1;
    if (clipped) return null;
    const out = { t, fs: parseFloat(cs.fontSize) || 16, fw: Number(cs.fontWeight) || 400, w: Math.round(r.width), h: Math.round(r.height) };
    const pick = (k, a) => { const v = el.getAttribute(a); if (v) out[k] = v.slice(0, 200); };
    pick('id', 'id'); pick('cls', 'class'); pick('alt', 'alt'); pick('aria', 'aria-label'); pick('src', 'src'); pick('role', 'role');
    if (t === 'svg' || t === 'img' || t === 'picture' || t === 'video' || t === 'canvas') return out;
    if (opaque(cs.backgroundColor) && el !== document.body && el !== document.documentElement) {
      const parentBg = el.parentElement ? getComputedStyle(el.parentElement).backgroundColor : '';
      out.bg = cs.backgroundColor !== parentBg;
    }
    const kids = [];
    for (const c of el.childNodes) { const k = visit(c); if (k) kids.push(k); }
    if (kids.length) out.c = kids;
    return out;
  };
  const meta = document.querySelector('meta[property="og:site_name"]');
  return { title: document.title || '', siteName: meta ? meta.getAttribute('content') : null, root: visit(document.body) || { t: 'body' } };
})()`;

/** In-page, after one Tab press: does the focused element show a focus indicator? */
const FOCUS_SCRIPT = `(() => {
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) return null;
  const cs = getComputedStyle(el);
  const outline = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0;
  const shadow = cs.boxShadow && cs.boxShadow !== 'none';
  return Boolean(outline || shadow);
})()`;

async function screenshotWebp(page: Page, width: number, maxHeight: number): Promise<Buffer> {
  const docHeight = await page.evaluate(
    '(() => Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0))()',
  );
  const height = Math.max(1, Math.min(Number(docHeight) || 900, maxHeight));
  const png = await page.screenshot({
    type: 'png',
    fullPage: true,
    clip: { x: 0, y: 0, width, height },
    animations: 'disabled',
    timeout: 8000,
  });
  return sharp(png).webp({ quality: 85 }).toBuffer();
}

/** 800x500 JPEG of the top of a screenshot, for share cards (satori cannot read WebP). */
export async function thumbJpeg(image: Buffer): Promise<Buffer> {
  return sharp(image)
    .resize({ width: 800 })
    .extract({ left: 0, top: 0, width: 800, height: 500 })
    .jpeg({ quality: 80 })
    .toBuffer()
    .catch(() =>
      sharp(image)
        .resize({ width: 800, height: 500, fit: 'cover', position: 'top' })
        .jpeg({ quality: 80 })
        .toBuffer(),
    );
}

async function load(page: Page, url: string, deadline: number) {
  const remaining = () => Math.max(1000, deadline - Date.now());
  let res;
  try {
    res = await page.goto(url, {
      waitUntil: 'domcontentloaded',
      timeout: Math.min(CAPTURE_LIMITS.navigationMs, remaining()),
    });
  } catch (err) {
    throw new CaptureError(
      `navigation failed: ${err instanceof Error ? err.message : String(err)}`,
      'We could not open that page. Check that it is public and loads in a browser.',
    );
  }
  if (res && res.status() >= 400) {
    throw new CaptureError(
      `HTTP ${res.status()}`,
      `That page answered with an error (${res.status()}). Try its home page.`,
    );
  }
  // Give late content a moment, bounded by the job deadline.
  await page
    .waitForLoadState('load', { timeout: Math.min(4000, remaining()) })
    .catch(() => undefined);
  await page.waitForTimeout(Math.min(300, remaining()));
  const finalUrl = page.url();
  if (finalUrl !== 'about:blank')
    await assertSafeUrl(finalUrl).catch((err) => {
      throw new CaptureError(String(err), 'That page redirected somewhere we cannot press.');
    });
}

export interface CaptureResult {
  sample: PageSample;
  snapshot: DomSnapshot;
  desktop: Buffer;
  mobile: Buffer;
  thumb: Buffer;
  finalUrl: string;
  timings: Record<string, number>;
  blockedRequests: number;
}

export async function captureUrl(
  rawUrl: string,
  opts: { lookup?: Lookup; mobile?: boolean } = {},
): Promise<CaptureResult> {
  const started = Date.now();
  const deadline = started + CAPTURE_LIMITS.totalMs;
  try {
    await assertSafeUrl(rawUrl, opts.lookup);
  } catch (err) {
    if (err instanceof UnsafeUrlError) throw new CaptureError(err.message, err.message);
    throw err;
  }
  const timings: Record<string, number> = {};
  const desk = CAPTURE_LIMITS.desktop;
  const context = await newSandboxContext({ width: desk.width, height: desk.height });
  const stats = await guardContext(context, opts.lookup);
  let result: Omit<CaptureResult, 'mobile' | 'timings'>;
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    await load(page, rawUrl, deadline);
    timings.load = Date.now() - started;
    const sample = (await page.evaluate(SAMPLE_SCRIPT)) as PageSample;
    const snapshot = (await page.evaluate(SNAPSHOT_SCRIPT)) as DomSnapshot;
    await page.keyboard.press('Tab').catch(() => undefined);
    sample.focusVisible = (await page.evaluate(FOCUS_SCRIPT).catch(() => null)) as boolean | null;
    await page.evaluate(
      'document.activeElement && document.activeElement.blur && document.activeElement.blur()',
    );
    timings.sample = Date.now() - started;
    const desktop = await screenshotWebp(page, desk.width, desk.maxHeight);
    const thumb = await thumbJpeg(desktop);
    timings.desktop = Date.now() - started;
    result = {
      sample,
      snapshot,
      desktop,
      thumb,
      finalUrl: page.url(),
      blockedRequests: stats.blocked,
    };
  } finally {
    await context.close().catch(() => undefined);
  }
  let mobile: Buffer = Buffer.alloc(0);
  if (opts.mobile !== false && Date.now() < deadline - 1500) {
    const mob = CAPTURE_LIMITS.mobile;
    const mctx = await newSandboxContext({ width: mob.width, height: mob.height });
    await guardContext(mctx, opts.lookup);
    try {
      const page = await mctx.newPage();
      page.setDefaultTimeout(6000);
      await load(page, rawUrl, deadline);
      mobile = await screenshotWebp(page, mob.width, mob.maxHeight);
    } catch {
      // The mobile view is a bonus; the desktop capture is what scoring needs.
    } finally {
      await mctx.close().catch(() => undefined);
    }
  }
  timings.mobile = Date.now() - started;
  return { ...result, mobile, timings };
}

/** Render reprint HTML offline (every network request blocked) to WebP plus a JPEG thumb. */
export async function renderHtml(
  html: string,
  scheme: 'light' | 'dark',
): Promise<{ image: Buffer; thumb: Buffer }> {
  const desk = CAPTURE_LIMITS.desktop;
  const context = await newSandboxContext({ width: desk.width, height: desk.height }, scheme);
  await context.route('**/*', (route) =>
    route.request().url().startsWith('data:') ? route.continue() : route.abort('blockedbyclient'),
  );
  try {
    const page = await context.newPage();
    await page.setContent(html, { waitUntil: 'load', timeout: 8000 });
    const image = await screenshotWebp(page, desk.width, desk.maxHeight);
    return { image, thumb: await thumbJpeg(image) };
  } finally {
    await context.close().catch(() => undefined);
  }
}
