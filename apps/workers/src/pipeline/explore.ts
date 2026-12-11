import sharp from 'sharp';
import type { Sql } from '@1press/db';
import type { PageSample } from '@1press/taste';
import { screenColors } from '../analyze/colors';
import { extractDesignSystem, isDarkHex } from '../analyze/design-system';
import { EmbeddingUnavailableError, embedImage, embedText } from '../analyze/embeddings';
import { ocrTextFromSample } from '../analyze/ocr';
import { tagScreen } from '../analyze/tag';
import { capturePage, type CaptureOptions } from '../capture/capture';
import { recordInteractions } from '../capture/interactions';
import { sampleKey } from '../gold/eval';
import { dHash, isNearDuplicate, type PageFingerprint } from '../discover/near-dup';
import { collectSitemapUrls, planPages, type PlannedPage } from '../discover/site-map';
import { cropScreen } from '../crops/crops';
import { detectFlows, flowPageType, stepNote } from '../flows/detect';
import { robotsCache, safeFetch } from '../net/safe-fetch';
import { routeScreen, rubricAvg, rubricFor, scorePage } from '../score';
import { storage as defaultStorage, type Storage } from '../storage';
import type { CaptureResult, ScreenTags } from '../types';
import {
  createVersion,
  replaceScreenVideos,
  upsertApp,
  upsertFlow,
  upsertScreen,
  type AppInput,
} from './publish';

/**
 * The Explorer for one web app (section 21 steps 2 to 6): map, capture, analyze, score, publish.
 * Re-runnable: screens upsert by version, page, viewport and theme; flows upsert by slug.
 */

export interface ExploreApp extends AppInput {
  seedPaths?: string[];
  seedFlow?: { name: string; type: string; paths: string[]; notes: string[] };
}

export interface ExploreOptions {
  maxPages?: number;
  storage?: Storage;
  capture?: Partial<CaptureOptions>;
  log?: (msg: string) => void;
  /** Use sitemaps when mapping (default true). */
  sitemaps?: boolean;
  /** Pages per app that get interaction videos (default 3; 0 turns videos off). */
  videoPages?: number;
}

export interface ExploreReport {
  app: string;
  appId: string;
  versionId: string | null;
  pages: { url: string; pageType: string; screenType?: string; ok: boolean; error?: string }[];
  screens: number;
  flows: number;
  crops: number;
  videos: number;
  routes: Record<'reference' | 'library' | 'candidate', number>;
  costCents: number;
  embeddings: boolean;
}

/** Flows kept per app; templates are tried in order of preference (D-engine-23). */
export const MAX_FLOWS_PER_APP = 5;

export const norm = (u: string) => {
  const x = new URL(u);
  x.hash = '';
  x.search = '';
  return x.href.replace(/\/$/, '');
};

export async function exploreApp(
  sql: Sql,
  app: ExploreApp,
  opts: ExploreOptions = {},
): Promise<ExploreReport> {
  const log = opts.log ?? (() => undefined);
  const store = opts.storage ?? defaultStorage();
  const appId = await upsertApp(sql, app);
  const report: ExploreReport = {
    app: app.slug,
    appId,
    versionId: null,
    pages: [],
    screens: 0,
    flows: 0,
    crops: 0,
    videos: 0,
    routes: { reference: 0, library: 0, candidate: 0 },
    costCents: 0,
    embeddings: true,
  };
  const captureOpts = { appSlug: app.slug, storage: store, ...opts.capture };
  const guard = opts.capture?.browser?.guard;

  // 1. Home first: its links seed the page plan.
  const captures = new Map<string, { plan: PlannedPage; result: CaptureResult }>();
  const prints = new Map<string, PageFingerprint>();
  const home: PlannedPage = { url: new URL(app.url).href, pageType: 'home', rank: 0, from: 'root' };
  try {
    const result = await capturePage(home.url, captureOpts);
    captures.set(home.url, { plan: home, result });
    const fp = await fingerprint(result, store);
    if (fp) prints.set(home.url, fp);
    report.pages.push({ url: home.url, pageType: 'home', ok: true });
  } catch (e) {
    report.pages.push({ url: home.url, pageType: 'home', ok: false, error: msg(e) });
    log(`${app.slug}: home failed: ${msg(e)}`);
  }

  // 2. Map the rest from seed paths, navigation and sitemaps.
  const homeShot = [...captures.values()][0]?.result.shots.find(
    (s) => s.viewport === 1440 && s.theme === 'light',
  );
  let sitemapUrls: string[] = [];
  if (opts.sitemaps !== false) {
    try {
      const origin = new URL(app.url).origin;
      const robotsSitemaps = await robotsCache(guard).sitemaps(origin);
      sitemapUrls = await collectSitemapUrls(
        origin,
        async (u) => (await safeFetch(u, { maxBytes: 8_000_000, guard })).text(),
        robotsSitemaps,
        { files: 3, urls: 3000 },
      );
    } catch (e) {
      log(`${app.slug}: sitemaps skipped: ${msg(e)}`);
    }
  }
  const robots = robotsCache(guard);
  const plan = planPages({
    appUrl: app.url,
    seedPaths: app.seedPaths,
    navLinks: homeShot?.links ?? [],
    sitemapUrls,
    cap: opts.maxPages ?? 8,
  });
  for (const p of plan) {
    if (
      captures.has(p.url) ||
      [...captures.values()].some((c) => norm(c.result.finalUrl) === norm(p.url))
    )
      continue;
    if (!(await robots.isAllowed(p.url).catch(() => false))) {
      report.pages.push({ url: p.url, pageType: p.pageType, ok: false, error: 'robots' });
      continue;
    }
    try {
      const result = await capturePage(p.url, captureOpts);
      if (result.status >= 400) throw new Error(`HTTP ${result.status}`);
      if (
        new URL(result.finalUrl).hostname.replace(/^www\./, '') !==
        new URL(app.url).hostname.replace(/^www\./, '')
      )
        throw new Error(`redirected off-site to ${result.finalUrl}`);
      if ([...captures.values()].some((c) => norm(c.result.finalUrl) === norm(result.finalUrl)))
        throw new Error('duplicate after redirect');
      const fp = await fingerprint(result, store);
      const twin = fp && [...prints].find(([, other]) => isNearDuplicate(fp, other))?.[0];
      if (twin) throw new Error(`near-duplicate of ${twin}`);
      captures.set(p.url, { plan: p, result });
      if (fp) prints.set(p.url, fp);
      report.pages.push({ url: p.url, pageType: p.pageType, ok: true });
      log(`${app.slug}: captured ${p.url}`);
    } catch (e) {
      report.pages.push({ url: p.url, pageType: p.pageType, ok: false, error: msg(e) });
      log(`${app.slug}: skip ${p.url}: ${msg(e)}`);
    }
  }
  if (!captures.size) return report;

  // 3. Analyze: one design system per capture run.
  const samples: PageSample[] = [];
  for (const { result } of captures.values()) {
    for (const s of result.shots)
      if (s.viewport === 1440 && (s.theme === 'light' || result.hasDarkMode))
        samples.push(s.sample);
  }
  const ds = extractDesignSystem(samples);
  const versionId = await createVersion(sql, appId, ds);
  report.versionId = versionId;

  // 4. Tag, score, embed and publish every variant.
  const screenIdsByUrl = new Map<string, string>();
  for (const [key, { result }] of captures) {
    const primary =
      result.shots.find((s) => s.viewport === 1440 && s.theme === 'light') ?? result.shots[0]!;
    const shot = await store.get(primary.view.key);
    const tagged = await tagScreen({
      url: result.finalUrl,
      title: result.title,
      sample: primary.sample,
      outline: primary.outline,
      appName: app.name,
      screenshot: shot ?? undefined,
    });
    report.costCents += tagged.usage?.costCents ?? 0;
    const tags: ScreenTags = tagged.tags;
    const page = report.pages.find((p) => p.url === key);
    if (page) page.screenType = tags.screenType;
    const ocr = ocrTextFromSample(primary.sample);
    // The tagger's inputs, kept beside the images so the gold-set eval can re-tag (P4-11).
    await store.put(
      sampleKey(primary.full.key),
      Buffer.from(
        JSON.stringify({ sample: primary.sample, outline: primary.outline, links: primary.links }),
      ),
      'application/json',
    );
    // Score stage: the page's rubric comes from its desktop light render (P4-06).
    const primaryScore = scorePage(primary.sample);
    const review = await rubricFor({
      taste: primaryScore,
      screenshot: shot,
      appName: app.name,
      url: result.finalUrl,
    });
    report.costCents += review.usage?.costCents ?? 0;
    if (review.fallbackReason)
      log(`${app.slug}: rubric fallback for ${result.finalUrl}: ${review.fallbackReason}`);
    let textEmb: number[] | null = null;
    try {
      [textEmb] = (await embedText([`${tags.title}. ${tags.summary} ${ocr.slice(0, 1500)}`])) as [
        number[],
      ];
    } catch (e) {
      if (!(e instanceof EmbeddingUnavailableError)) throw e;
      report.embeddings = false;
    }
    for (const s of result.shots) {
      if (s.theme === 'dark' && !result.hasDarkMode) continue;
      let imgEmb: number[] | null = null;
      if (report.embeddings) {
        const buf = await store.get(s.view.key);
        try {
          imgEmb = buf ? await embedImage(buf) : null;
        } catch (e) {
          if (!(e instanceof EmbeddingUnavailableError)) throw e;
          report.embeddings = false;
        }
      }
      const isPrimary = s === primary;
      const score = isPrimary ? primaryScore : scorePage(s.sample);
      // Only the desktop light render can become a curator candidate; variants follow their score.
      const route = routeScreen(score.score, isPrimary ? review.rubric : null);
      report.routes[route]++;
      // Without dark mode the single render is labeled by how it actually looks (D-engine-12).
      const theme = result.hasDarkMode
        ? s.theme
        : await appearance(s.sample, await store.get(s.full.key));
      const id = await upsertScreen(sql, {
        appId,
        versionId,
        pageUrl: norm(result.finalUrl),
        viewport: s.viewport,
        theme,
        matchAnyTheme: !result.hasDarkMode,
        image: s.full,
        tags: {
          ...tags,
          styles:
            theme === 'dark' && !tags.styles.includes('dark')
              ? [...tags.styles, 'dark']
              : tags.styles,
        },
        ocrText: ocr,
        colors: screenColors(s.sample),
        tasteScore: score.score,
        score: {
          marks: score.marks,
          route,
          ...(isPrimary
            ? {
                rubric: review.rubric,
                rubricAvg: rubricAvg(review.rubric),
                rubricModel: review.model,
                rubricNote: review.note,
              }
            : {}),
        },
        textEmbedding: textEmb,
        imageEmbedding: imgEmb,
      });
      report.screens++;
      if (s.viewport === 1440 && s.theme === 'light') {
        screenIdsByUrl.set(norm(result.finalUrl), id);
        // Element crops (P4-05) from the desktop light render only, so each component is cut once.
        const full = await store.get(s.full.key);
        if (full) {
          try {
            const crops = await cropScreen(sql, {
              screenId: id,
              image: full,
              keyBase: s.full.key.replace(/\/[^/]+$/, ''),
              outline: s.outline,
              sample: s.sample,
              storage: store,
            });
            report.crops += crops.length;
          } catch (e) {
            log(`${app.slug}: crops failed for ${result.finalUrl}: ${msg(e)}`);
          }
        }
      }
    }
  }

  // 4b. Interaction videos on the pages most likely to have them (pricing toggles, menus, FAQs).
  const videoPages = opts.videoPages ?? 3;
  if (videoPages > 0) {
    const order = ['pricing', 'home', 'features', 'product', 'help-center', 'docs'];
    const rank = (t: string | undefined) => order.indexOf(t ?? '') + 1 || order.length + 1;
    const pick = [...captures.values()]
      .map(({ result }) => {
        const page = report.pages.find(
          (p) => norm(p.url) === norm(result.url) || norm(p.url) === norm(result.finalUrl),
        );
        return { result, type: page?.screenType ?? page?.pageType };
      })
      .sort((a, b) => rank(a.type) - rank(b.type))
      .slice(0, videoPages);
    for (const { result } of pick) {
      const screenId = screenIdsByUrl.get(norm(result.finalUrl));
      const shot = result.shots.find((s) => s.viewport === 1440 && s.theme === 'light');
      if (!screenId || !shot) continue;
      try {
        const clips = await recordInteractions(result.finalUrl, {
          keyBase: shot.full.key.replace(/\/[^/]+$/, ''),
          storage: store,
          browser: opts.capture?.browser,
          log,
        });
        await replaceScreenVideos(sql, screenId, clips);
        report.videos += clips.length;
      } catch (e) {
        log(`${app.slug}: videos failed for ${result.finalUrl}: ${msg(e)}`);
      }
    }
  }

  // 5. Flows from navigation, falling back to the seed flow.
  const pages = [...captures.values()].map(({ result }) => {
    const primary =
      result.shots.find((s) => s.viewport === 1440 && s.theme === 'light') ?? result.shots[0]!;
    const page = report.pages.find(
      (p) => norm(p.url) === norm(result.url) || norm(p.url) === norm(result.finalUrl),
    );
    return {
      url: norm(result.finalUrl),
      pageType: flowPageType(result.finalUrl, page?.screenType ?? page?.pageType),
      links: [
        ...new Set(primary.links.map((l) => safeNorm(l.href)).filter((x): x is string => !!x)),
      ],
    };
  });
  let flows = detectFlows(pages, { maxFlows: MAX_FLOWS_PER_APP });
  if (!flows.length && app.seedFlow) {
    const urls = app.seedFlow.paths
      .map((p) => safeNorm(new URL(p, app.url).href))
      .filter((u): u is string => !!u && screenIdsByUrl.has(u));
    if (urls.length >= 2)
      flows = [
        {
          flowType: app.seedFlow.type,
          name: app.seedFlow.name,
          urls,
          stepNotes: urls.map(
            (u, i) =>
              app.seedFlow!.notes[
                app.seedFlow!.paths.findIndex((p) => safeNorm(new URL(p, app.url).href) === u)
              ] ?? stepNote('other', i, urls.length),
          ),
        },
      ];
  }
  for (const f of flows) {
    const ids = f.urls.map((u) => screenIdsByUrl.get(u)).filter((x): x is string => !!x);
    if (ids.length < 2) continue;
    await upsertFlow(sql, {
      appId,
      slug: `${app.slug}-${f.flowType}-${slugify(f.name)}`,
      name: f.name,
      flowType: f.flowType,
      screenIds: ids,
      stepNotes: f.stepNotes,
    });
    report.flows++;
  }
  return report;
}

/** First-screen hash and page text of the desktop light render, for near-duplicate checks. */
async function fingerprint(result: CaptureResult, store: Storage): Promise<PageFingerprint | null> {
  const shot =
    result.shots.find((s) => s.viewport === 1440 && s.theme === 'light') ?? result.shots[0];
  const buf = shot && (await store.get(shot.view.key));
  return buf ? { hash: await dHash(buf), text: ocrTextFromSample(shot.sample) } : null;
}

function safeNorm(u: string): string | null {
  try {
    return norm(u);
  } catch {
    return null;
  }
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Light or dark for pages that ignore prefers-color-scheme: the mean luminance of the whole page
 * (a dark hero over a light page is light), else the page background (D-engine-12, D-engine-20).
 */
export async function appearance(
  sample: PageSample,
  full?: Buffer | null,
): Promise<'light' | 'dark'> {
  if (full) {
    const { channels } = await sharp(full).resize({ width: 64 }).greyscale().stats();
    const mean = (channels[0]?.mean ?? 255) / 255;
    return mean < 0.45 ? 'dark' : 'light';
  }
  const ds = extractDesignSystem([sample]);
  const bg = ds.palette.find((p) => p.role === 'background')?.hex;
  return bg && isDarkHex(bg) ? 'dark' : 'light';
}
