/**
 * Site mapper (P4-02): build a capped, prioritized page plan for one app from its sitemaps and
 * navigation links. Pure functions plus one orchestrator with injected fetching.
 */

export interface PlannedPage {
  url: string;
  /** Best guess from the path; the tagger decides the final screen type. */
  pageType: string;
  /** Lower runs first. */
  rank: number;
  from: 'root' | 'nav' | 'sitemap' | 'seed';
}

/** Page types worth capturing, in priority order, with path patterns. */
const PAGE_TYPES: [string, RegExp][] = [
  ['home', /^\/?$/],
  [
    'pricing',
    /^\/(pricing|plans?|our-pricing-plans|subscribe|subscriptions|pro|premium|upgrade|super|nitro|gold|max)\/?$/,
  ],
  [
    'sign-up',
    /^\/(signup|sign-up|register|join|get-started|start|free-trial|create-account|accounts\/emailsignup|dashboard\/sign-up|register\/free)\/?$/,
  ],
  ['sign-in', /^\/(login|log-in|signin|sign-in|dashboard\/sign-in|accounts\/login)\/?$/],
  [
    'features',
    /^\/(features?|product|products|platform|how-it-works|tour|overview)(\/[a-z0-9-]+)?\/?$/,
  ],
  ['customers', /^\/(customers|case-studies|stories|testimonials)\/?$/],
  ['changelog', /^\/(changelog|releases|whats-new|updates)\/?$/],
  ['download', /^\/(download|downloads|desktop|mobile|apps?)\/?$/],
  ['integrations', /^\/(integrations|apps|marketplace|store|extensions)\/?$/],
  ['docs', /^\/(docs|documentation|developers|api|guides?)\/?$/],
  ['enterprise', /^\/(enterprise|business|teams|for-teams)\/?$/],
  ['templates', /^\/(templates|gallery|examples|showcase)\/?$/],
  ['security', /^\/(security|trust|privacy-center)\/?$/],
  ['about', /^\/(about|about-us|company|mission|manifesto|method)\/?$/],
  ['careers', /^\/(careers|jobs)\/?$/],
  ['contact', /^\/(contact|contact-sales|sales|demo|book-a-demo)\/?$/],
  ['help-center', /^\/(help|support|faq)\/?$/],
  ['blog', /^\/(blog|news|journal|articles)\/?$/],
  ['blog-post', /^\/(blog|news|journal|articles)\/[^/]+\/?$/],
  ['legal', /^\/(legal|terms|privacy|tos|cookies?)(\/[a-z0-9-]+)?\/?$/],
];
const TYPE_RANK = new Map(PAGE_TYPES.map(([t], i) => [t, i]));
/** Types never worth a capture slot in the seed plan. */
const SKIP = new Set(['legal', 'careers']);
/** Locale prefixes collapse onto the default-language page. */
const LOCALE = /^\/([a-z]{2}(-[a-z]{2})?|[a-z]{2}_[A-Z]{2})(?=\/|$)/i;
const ASSET = /\.(png|jpe?g|gif|svg|webp|pdf|zip|xml|json|txt|mp4|mov|ico|css|js)$/i;

export function stripLocale(path: string): string {
  const m = LOCALE.exec(path);
  if (!m) return path;
  const code = m[1]!.toLowerCase();
  // Only strip things that look like languages, not real one-word sections like /ai or /go.
  const langs = new Set([
    'en',
    'us',
    'en-us',
    'en-gb',
    'de',
    'fr',
    'es',
    'it',
    'ja',
    'ko',
    'pt',
    'pt-br',
    'nl',
    'sv',
    'zh',
    'zh-cn',
    'zh-tw',
    'pl',
    'tr',
    'ru',
    'en_us',
    'en-au',
    'en-ca',
    'en-in',
  ]);
  if (!langs.has(code)) return path;
  const rest = path.slice(m[0].length) || '/';
  return LOCALE.test(rest) ? stripLocale(rest) : rest;
}

export function classifyPath(url: string): string {
  let path: string;
  try {
    path = new URL(url).pathname;
  } catch {
    return 'other';
  }
  path = stripLocale(path.toLowerCase()).replace(/\/+$/, '') || '/';
  for (const [t, re] of PAGE_TYPES) if (re.test(path)) return t;
  return 'other';
}

export function parseSitemap(xml: string): { urls: string[]; sitemaps: string[] } {
  const locs = (tag: string) =>
    [
      ...xml.matchAll(
        new RegExp(`<${tag}>[\\s\\S]*?<loc>\\s*([^<\\s]+)\\s*</loc>[\\s\\S]*?</${tag}>`, 'g'),
      ),
    ].map((m) => m[1]!.replace(/&amp;/g, '&'));
  return { urls: locs('url'), sitemaps: locs('sitemap') };
}

/** A template key so /blog/a and /blog/b count as one kind of page. */
export function templateKey(url: string): string {
  const u = new URL(url);
  const parts = stripLocale(u.pathname.toLowerCase())
    .split('/')
    .filter(Boolean)
    .map((p, i) => (i === 0 ? p : ':slug'));
  return `${u.hostname.replace(/^www\./, '')}/${parts.slice(0, 2).join('/')}`;
}

export interface PlanInput {
  appUrl: string;
  navLinks?: { href: string; text?: string; inNav?: boolean }[];
  sitemapUrls?: string[];
  seedPaths?: string[];
  /** Robots check for a path; defaults to allow. */
  allowed?: (url: string) => boolean;
  cap?: number;
}

/** Same-site, non-asset, deduped by locale and template, ranked by page type then source. */
export function planPages(input: PlanInput): PlannedPage[] {
  const base = new URL(input.appUrl);
  const host = base.hostname.replace(/^www\./, '');
  const cap = input.cap ?? 8;
  const allowed = input.allowed ?? (() => true);
  const out: PlannedPage[] = [];
  const seenPath = new Set<string>();
  const perTemplate = new Map<string, number>();
  const perType = new Map<string, number>();
  const hasLinks = (input.navLinks ?? []).length + (input.sitemapUrls ?? []).length > 0;

  const consider = (raw: string, from: PlannedPage['from'], order: number) => {
    let u: URL;
    try {
      u = new URL(raw, base);
    } catch {
      return;
    }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return;
    if (u.hostname.replace(/^www\./, '') !== host) return;
    if (ASSET.test(u.pathname)) return;
    u.hash = '';
    u.search = '';
    const key = stripLocale(u.pathname.toLowerCase()).replace(/\/+$/, '') || '/';
    if (seenPath.has(key)) return;
    const pageType = classifyPath(u.href);
    if (SKIP.has(pageType)) return;
    const tpl = templateKey(u.href);
    if ((perTemplate.get(tpl) ?? 0) >= 1 && pageType !== 'home') return;
    const typeLimit = pageType === 'other' ? 3 : pageType === 'features' ? 2 : 1;
    if ((perType.get(pageType) ?? 0) >= typeLimit) return;
    if (!allowed(u.href)) return;
    seenPath.add(key);
    perTemplate.set(tpl, (perTemplate.get(tpl) ?? 0) + 1);
    perType.set(pageType, (perType.get(pageType) ?? 0) + 1);
    const sourceRank = { root: 0, seed: 1, nav: 2, sitemap: 3 }[from];
    const typeRank = TYPE_RANK.get(pageType) ?? PAGE_TYPES.length;
    out.push({
      url: u.href,
      pageType,
      from,
      // Guessed paths go after every real link when the home page gave us links (D-engine-25).
      rank:
        (from === 'seed' && hasLinks ? 1_000_000 : 0) +
        typeRank * 1000 +
        sourceRank * 100 +
        Math.min(order, 99),
    });
  };

  consider(base.href, 'root', 0);
  // Real links claim page-type slots before guessed seed paths, so a site whose pricing lives
  // at /plans is not left with a 404 at /pricing (D-engine-25).
  (input.navLinks ?? [])
    .filter((l) => l.inNav !== false)
    .forEach((l, i) => consider(l.href, 'nav', i));
  (input.navLinks ?? [])
    .filter((l) => l.inNav === false)
    .forEach((l, i) => consider(l.href, 'nav', 50 + i));
  (input.seedPaths ?? []).forEach((p, i) => consider(p, 'seed', i));
  (input.sitemapUrls ?? []).slice(0, 5000).forEach((s, i) => consider(s, 'sitemap', i));

  return out.sort((a, b) => a.rank - b.rank).slice(0, cap);
}

/** Fetch sitemaps (index-aware, bounded) for an origin. Sitemap URLs come from robots.txt or /sitemap.xml. */
export async function collectSitemapUrls(
  origin: string,
  fetchText: (url: string) => Promise<string>,
  robotsSitemaps: string[] = [],
  limits = { files: 4, urls: 5000 },
): Promise<string[]> {
  const queue = robotsSitemaps.length ? [...robotsSitemaps] : [`${origin}/sitemap.xml`];
  const urls: string[] = [];
  let files = 0;
  while (queue.length && files < limits.files && urls.length < limits.urls) {
    const next = queue.shift()!;
    files++;
    const xml = await fetchText(next).catch(() => '');
    if (!xml) continue;
    const r = parseSitemap(xml);
    urls.push(...r.urls);
    // Prefer page-ish child sitemaps over blog/post ones.
    queue.push(
      ...r.sitemaps.sort(
        (a, b) =>
          Number(/post|blog|article|news/i.test(a)) - Number(/post|blog|article|news/i.test(b)),
      ),
    );
  }
  return urls.slice(0, limits.urls);
}
