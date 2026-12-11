/**
 * Web capture (section 21, step 2): one public page at 390/768/1440 px in light and dark.
 * Each variant gives a full-page image (capped at 8,000 px), a first-screen image, a style
 * sample, a DOM outline and the page's links.
 *
 * Sandbox: a fresh browser context per theme (no cookies, storage or secrets), service workers
 * and downloads off, every request checked by a route handler and forced through the guard
 * proxy (see net/guard-proxy.ts). One navigation per theme; widths are switched by resizing.
 */
import sharp from 'sharp';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { config } from '../config';
import {
  VIEWPORTS,
  type CaptureResult,
  type CaptureShot,
  type Theme,
  type Viewport,
} from '../types';
import { BlockedUrlError, checkUrl, type GuardOptions } from '../net/url-guard';
import { startGuardProxy, type GuardProxy } from '../net/guard-proxy';
import { hostLimiter, type HostRateLimiter } from '../net/rate-limit';
import { robotsCache } from '../net/safe-fetch';
import { storage as defaultStorage, type Storage } from '../storage';
import { captureHash, screenKeyBase, storeImage } from './images';
import { NAME_SHIM, runSampler } from './sampler';

export const MAX_FULL_HEIGHT = 8000;
export const VIEWPORT_HEIGHTS: Record<Viewport, number> = { 390: 844, 768: 1024, 1440: 900 };
const NAV_TIMEOUT_MS = 30_000;
/** Mean absolute grey difference (0..255) above which dark differs materially from light. */
export const DARK_DIFF_THRESHOLD = 10;

export interface CaptureBrowser {
  browser: Browser;
  proxy: GuardProxy;
  /** Guard options used by the proxy and route handler; undefined in production. */
  guard: GuardOptions | undefined;
  close(): Promise<void>;
}

export async function launchCaptureBrowser(guard?: GuardOptions): Promise<CaptureBrowser> {
  const proxy = await startGuardProxy(guard);
  const browser = await chromium.launch({
    headless: true,
    proxy: { server: proxy.url },
    args: [
      '--disable-dev-shm-usage',
      '--disable-extensions',
      '--disable-sync',
      '--disable-background-networking',
      '--no-first-run',
      '--mute-audio',
      '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
    ],
  });
  return {
    browser,
    proxy,
    guard,
    close: async () => {
      await browser.close().catch(() => {});
      await proxy.close();
    },
  };
}

let shared: Promise<CaptureBrowser> | null = null;
/** The worker's shared capture browser, launched on first use. */
export function getBrowser(): Promise<CaptureBrowser> {
  shared ??= launchCaptureBrowser();
  return shared;
}
export async function closeBrowser(): Promise<void> {
  const b = shared;
  shared = null;
  if (b) await (await b).close();
}
/** Runs `fn` with a dedicated browser that is closed afterwards. */
export async function withBrowser<T>(
  fn: (b: CaptureBrowser) => Promise<T>,
  guard?: GuardOptions,
): Promise<T> {
  const b = await launchCaptureBrowser(guard);
  try {
    return await fn(b);
  } finally {
    await b.close();
  }
}

export interface CaptureOptions {
  appSlug: string;
  viewports?: readonly Viewport[];
  themes?: readonly Theme[];
  browser?: CaptureBrowser;
  storage?: Storage;
  limiter?: HostRateLimiter;
  /** Check robots.txt before capturing (default true). */
  robots?: boolean;
  navTimeoutMs?: number;
}

/** Hides common consent banners with CSS. Never clicks "accept". */
const HIDE_CSS =
  [
    '#onetrust-consent-sdk',
    '#onetrust-banner-sdk',
    '.onetrust-pc-dark-filter',
    '#CybotCookiebotDialog',
    '#CybotCookiebotDialogBodyUnderlay',
    '#usercentrics-root',
    '#didomi-host',
    '.qc-cmp2-container',
    '.fc-consent-root',
    '#truste-consent-track',
    '.truste_box_overlay',
    '.truste_overlay',
    '[id^="sp_message_container"]',
    '.cc-window',
    '.cc-banner',
    '#cookie-banner',
    '#cookie-consent',
    '#cookieConsent',
    '#cookie-notice',
    '.cookie-banner',
    '.cookie-consent',
    '.cookie-notice',
    '#gdpr-cookie-message',
    '.osano-cm-window',
    '#hs-eu-cookie-confirmation',
    '[aria-label*="cookie" i][role="dialog"]',
    '[aria-label*="consent" i][role="dialog"]',
    '[class*="CookieBanner"]',
    '[id*="cookie-banner" i]',
    '[class*="cookie-banner" i]',
  ].join(',\n') + ' { display: none !important; visibility: hidden !important; }';

const INIT_SCRIPT = `${NAME_SHIM}
(() => {
  const css = ${JSON.stringify(HIDE_CSS)};
  const add = () => {
    if (document.getElementById('__1press_hide')) return;
    const s = document.createElement('style');
    s.id = '__1press_hide';
    s.textContent = css;
    (document.head || document.documentElement).appendChild(s);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add);
  else add();
})();`;

/**
 * Scroll down in steps so lazy images and scroll-triggered reveals load, then wait (bounded) for
 * images to finish, and return to the top.
 */
const SCROLL_SCRIPT = `(async () => {
  const max = ${MAX_FULL_HEIGHT};
  const step = Math.max(200, Math.round(window.innerHeight * 0.75));
  const deadline = Date.now() + 8000;
  for (let y = 0; y < Math.min(document.documentElement.scrollHeight, max) && Date.now() < deadline; y += step) {
    window.scrollTo(0, y);
    await new Promise((r) => setTimeout(r, 180));
  }
  const pending = Array.from(document.images).filter((i) => !i.complete && i.getBoundingClientRect().top < max);
  await Promise.race([
    Promise.all(pending.map((i) => new Promise((r) => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); }))),
    new Promise((r) => setTimeout(r, 3000)),
  ]);
  window.scrollTo(0, 0);
  await new Promise((r) => setTimeout(r, 120));
  return true;
})()`;

/**
 * Consent overlays the selector list misses: fixed or sticky boxes that talk about cookies or
 * consent and offer a few buttons are hidden with CSS. Nothing is clicked (D-engine-20).
 */
export const HIDE_CONSENT_SCRIPT = `(() => {
  const words = /\\b(cookies?|consent|gdpr|tracking technologies|privacy (choices|preferences|settings))\\b/i;
  let hidden = 0;
  for (const el of Array.from(document.querySelectorAll('body *'))) {
    const s = getComputedStyle(el);
    if (s.position !== 'fixed' && s.position !== 'sticky') continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const text = (el.innerText || '').slice(0, 1500);
    if (!words.test(text)) continue;
    const buttons = el.querySelectorAll('button, [role="button"], a[href="#"], input[type="button"]').length;
    if (buttons < 1 || buttons > 8 || text.length > 1500) continue;
    // Not the site header: headers are short and hold navigation.
    if (el.querySelector('nav') && r.top < 5 && r.height < 120) continue;
    el.style.setProperty('display', 'none', 'important');
    hidden++;
  }
  if (hidden && document.body) {
    document.documentElement.style.setProperty('overflow', 'auto', 'important');
    document.body.style.setProperty('overflow', 'auto', 'important');
  }
  return hidden;
})()`;

const FONTS_SCRIPT = `Promise.race([
  document.fonts ? document.fonts.ready.then(() => true) : Promise.resolve(true),
  new Promise((r) => setTimeout(() => r(false), 5000)),
])`;

function userAgent(browser: Browser): string {
  return `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${browser.version()} Safari/537.36 ${config.userAgent}`;
}

/** Route handler: aborts non-http(s) and requests whose host fails the guard (cached per origin). */
async function guardRoutes(
  context: BrowserContext,
  guard: GuardOptions | undefined,
  blocked: string[],
): Promise<void> {
  const verdicts = new Map<string, Promise<string | null>>();
  await context.route('**/*', async (route) => {
    const raw = route.request().url();
    if (raw.startsWith('data:') || raw.startsWith('blob:')) return route.continue();
    let origin: string;
    try {
      origin = new URL(raw).origin;
    } catch {
      blocked.push(`${raw} (invalid URL)`);
      return route.abort('blockedbyclient');
    }
    let verdict = verdicts.get(origin);
    if (!verdict) {
      verdict = checkUrl(raw, guard).then((r) => (r.ok ? null : r.reason));
      verdicts.set(origin, verdict);
    }
    const reason = await verdict;
    if (reason) {
      blocked.push(`${raw} (${reason})`);
      return route.abort('blockedbyclient');
    }
    return route.continue();
  });
}

/**
 * A sandboxed context: no cookies, storage, service workers, downloads or permissions, reduced
 * motion, consent banners hidden, every request held to the URL guard. Shared by page capture
 * and interaction videos.
 */
export async function newCaptureContext(
  cb: CaptureBrowser,
  opts: {
    viewport: { width: number; height: number };
    colorScheme?: Theme;
    reducedMotion?: 'reduce' | 'no-preference';
    recordVideo?: { dir: string; size: { width: number; height: number } };
  },
  blocked: string[] = [],
): Promise<BrowserContext> {
  const context = await cb.browser.newContext({
    viewport: opts.viewport,
    deviceScaleFactor: 1,
    colorScheme: opts.colorScheme ?? 'light',
    reducedMotion: opts.reducedMotion ?? 'reduce',
    userAgent: userAgent(cb.browser),
    locale: 'en-US',
    timezoneId: 'UTC',
    javaScriptEnabled: true,
    acceptDownloads: false,
    serviceWorkers: 'block',
    permissions: [],
    ignoreHTTPSErrors: false,
    ...(opts.recordVideo ? { recordVideo: opts.recordVideo } : {}),
  });
  try {
    await context.addInitScript(INIT_SCRIPT);
    await guardRoutes(context, cb.guard, blocked);
  } catch (e) {
    await context.close().catch(() => {});
    throw e;
  }
  return context;
}

export async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
  await page.evaluate(FONTS_SCRIPT).catch(() => {});
}

/** Mean absolute difference (0..255) between two images, compared as 64x64 greyscale. */
export async function imageDifference(a: Buffer, b: Buffer): Promise<number> {
  const norm = (x: Buffer) => sharp(x).resize(64, 64, { fit: 'fill' }).greyscale().raw().toBuffer();
  const [ra, rb] = await Promise.all([norm(a), norm(b)]);
  let sum = 0;
  for (let i = 0; i < ra.length; i++) sum += Math.abs((ra[i] ?? 0) - (rb[i] ?? 0));
  return sum / ra.length;
}

export async function capturePage(url: string, opts: CaptureOptions): Promise<CaptureResult> {
  const t0 = Date.now();
  const timings: Record<string, number> = {};
  const cb = opts.browser ?? (await getBrowser());
  const guard = cb.guard;
  const store = opts.storage ?? defaultStorage();
  const limiter = opts.limiter ?? hostLimiter;
  const viewports = [...(opts.viewports ?? VIEWPORTS)];
  const themes = [...(opts.themes ?? (['light', 'dark'] as const))];

  const checked = await checkUrl(url, guard);
  if (!checked.ok) throw new BlockedUrlError(url, checked.reason);
  const target = checked.url;

  let crawlDelayMs = 0;
  if (opts.robots !== false) {
    const robots = robotsCache(guard);
    if (!(await robots.isAllowed(target)))
      throw new BlockedUrlError(target.href, 'disallowed by robots.txt');
    crawlDelayMs = ((await robots.crawlDelay(target)) ?? 0) * 1000;
  }
  timings.guard = Date.now() - t0;

  const capturedAt = new Date();
  const shots: CaptureShot[] = [];
  const viewPngs = new Map<string, Buffer>();
  const blocked: string[] = [];
  let finalUrl = target.href;
  let title = '';
  let status = 0;
  let hash = '';

  for (const theme of themes) {
    const first = viewports[0] ?? 1440;
    const context = await newCaptureContext(
      cb,
      {
        viewport: { width: first, height: VIEWPORT_HEIGHTS[first] },
        colorScheme: theme,
      },
      blocked,
    );
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(NAV_TIMEOUT_MS);

      await limiter.wait(target.host, crawlDelayMs);
      const tn = Date.now();
      const response = await page.goto(target.href, {
        waitUntil: 'domcontentloaded',
        timeout: opts.navTimeoutMs ?? NAV_TIMEOUT_MS,
      });
      if (!response) throw new Error(`no response for ${target.href}`);
      const landed = await checkUrl(page.url(), guard);
      if (!landed.ok) throw new BlockedUrlError(page.url(), landed.reason);
      await settle(page);
      await page.evaluate(HIDE_CONSENT_SCRIPT).catch(() => 0);
      await page.evaluate(SCROLL_SCRIPT).catch(() => {});
      await settle(page);
      await page.evaluate(HIDE_CONSENT_SCRIPT).catch(() => 0);
      timings[`${theme}.nav`] = Date.now() - tn;

      if (theme === themes[0]) {
        finalUrl = page.url();
        title = await page.title();
        status = response.status();
        hash = captureHash(finalUrl, capturedAt);
      }

      const ts = Date.now();
      for (const vp of viewports) {
        await page.setViewportSize({ width: vp, height: VIEWPORT_HEIGHTS[vp] });
        await page.evaluate('window.scrollTo(0, 0)');
        await page.waitForTimeout(250);
        await page.evaluate(FONTS_SCRIPT).catch(() => {});

        const shotOpts = {
          type: 'png' as const,
          animations: 'disabled' as const,
          caret: 'hide' as const,
          timeout: NAV_TIMEOUT_MS,
        };
        const viewPng = await page.screenshot({ ...shotOpts, fullPage: false });
        const docHeight = Number(
          await page.evaluate(
            'Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0)',
          ),
        );
        const fullPng = await page.screenshot({
          ...shotOpts,
          fullPage: true,
          ...(docHeight > MAX_FULL_HEIGHT
            ? { clip: { x: 0, y: 0, width: vp, height: MAX_FULL_HEIGHT } }
            : {}),
        });
        const sampled = await runSampler(page, theme);
        viewPngs.set(`${vp}-${theme}`, viewPng);

        const [full, view] = await Promise.all([
          storeImage(fullPng, screenKeyBase(opts.appSlug, hash, vp, theme, 'full'), store),
          storeImage(viewPng, screenKeyBase(opts.appSlug, hash, vp, theme, 'view'), store),
        ]);
        shots.push({
          viewport: vp,
          theme,
          full,
          view,
          sample: sampled.sample,
          outline: sampled.outline,
          links: sampled.links,
        });
      }
      timings[`${theme}.shots`] = Date.now() - ts;
    } finally {
      await context.close().catch(() => {});
    }
  }

  let hasDarkMode = false;
  if (themes.includes('light') && themes.includes('dark')) {
    for (const vp of viewports) {
      const a = viewPngs.get(`${vp}-light`);
      const b = viewPngs.get(`${vp}-dark`);
      if (a && b && (await imageDifference(a, b)) > DARK_DIFF_THRESHOLD) {
        hasDarkMode = true;
        break;
      }
    }
  }

  timings.blockedRequests = blocked.length;
  timings.total = Date.now() - t0;
  return {
    url,
    finalUrl,
    title,
    status,
    shots,
    hasDarkMode,
    capturedAt: capturedAt.toISOString(),
    timings,
  };
}
