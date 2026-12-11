/**
 * Discover adapters (section 21 step 1). Each adapter turns one public source into candidates.
 * Fetching is injected so tests run on recorded fixtures and live runs go through safe fetch.
 */
export type Platform = 'web' | 'ios' | 'android';

export interface Candidate {
  source: string;
  name: string;
  /** Site URL to capture. Null when it must be resolved from `sourceUrl` first. */
  url: string | null;
  sourceUrl: string;
  category: string | null;
  platform: Platform;
  /** 0..1 popularity within the source. */
  popularity: number;
  meta?: Record<string, unknown>;
}

export type FetchText = (url: string) => Promise<string>;

export interface Adapter {
  name: string;
  /** Public URL the adapter reads. */
  feedUrl: string;
  parse(body: string): Candidate[];
}

const decode = (s: string): string =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .trim();

const rankPopularity = (i: number, n: number): number => (n <= 1 ? 1 : 1 - i / (n - 1)) * 0.9 + 0.1;

/** Map free-form source tags to vocab categories. */
export function guessCategory(text: string): string | null {
  const t = text.toLowerCase();
  const rules: [RegExp, string][] = [
    [/\b(ai|llm|gpt|agent|model)\b/, 'ai'],
    [/\b(bank|payment|fintech|finance|invest|crypto|wallet)\b/, 'fintech'],
    [/\b(developer|dev ?tools?|api|code|coding|database|infra|devops|self-host)\b/, 'dev-tools'],
    [/\b(design|figma|creative|portfolio)\b/, 'design'],
    [/\b(email|calendar|notes?|task|productivity|inbox|docs?)\b/, 'productivity'],
    [/\b(shop|commerce|store|retail)\b/, 'commerce'],
    [/\b(health|fitness|meditation|medical|sleep)\b/, 'health'],
    [/\b(learn|education|course|language)\b/, 'education'],
    [/\b(travel|trip|hotel|flight|ride)\b/, 'travel'],
    [/\b(social|community|chat|messag)\b/, 'social'],
    [/\b(music|video|media|news|podcast|game)\b/, 'media'],
  ];
  for (const [re, c] of rules) if (re.test(t)) return c;
  return null;
}

export const productHunt: Adapter = {
  name: 'producthunt',
  feedUrl: 'https://www.producthunt.com/feed',
  parse(xml) {
    const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((m) => m[1] ?? '');
    return entries.map((e, i) => {
      const title = decode(/<title>([\s\S]*?)<\/title>/.exec(e)?.[1] ?? '');
      const page = /<link rel="alternate" type="text\/html" href="([^"]+)"/.exec(e)?.[1] ?? '';
      const content = decode(/<content[^>]*>([\s\S]*?)<\/content>/.exec(e)?.[1] ?? '');
      const tagline = decode(/<p>\s*([\s\S]*?)\s*<\/p>/.exec(content)?.[1] ?? '');
      const redirect =
        /href="(https:\/\/www\.producthunt\.com\/r\/p\/[^"]+)"/.exec(content)?.[1] ?? null;
      return {
        source: 'producthunt',
        name: title,
        url: null,
        sourceUrl: redirect ? decode(redirect) : page,
        category: guessCategory(`${title} ${tagline}`),
        platform: 'web' as const,
        popularity: rankPopularity(i, entries.length),
        meta: { tagline, page },
      };
    });
  },
};

interface HnHit {
  title: string;
  url?: string;
  points?: number;
  objectID: string;
}

export const showHn: Adapter = {
  name: 'showhn',
  feedUrl:
    'https://hn.algolia.com/api/v1/search?tags=show_hn&numericFilters=points%3E40&hitsPerPage=50',
  parse(body) {
    const hits = (JSON.parse(body) as { hits: HnHit[] }).hits.filter((h) => h.url);
    const max = Math.max(1, ...hits.map((h) => h.points ?? 0));
    return hits.map((h) => {
      const name = h.title
        .replace(/^Show HN:\s*/i, '')
        .split(/\s[–—-]\s/)[0]!
        .trim();
      return {
        source: 'showhn',
        name,
        url: h.url!,
        sourceUrl: `https://news.ycombinator.com/item?id=${h.objectID}`,
        category: guessCategory(h.title),
        platform: 'web' as const,
        popularity: Math.min(1, 0.1 + (h.points ?? 0) / max),
        meta: { points: h.points ?? 0 },
      };
    });
  },
};

interface YcHit {
  title: string;
  tagline?: string;
  total_vote_count?: number;
  search_path?: string;
  company?: { name: string; url?: string; tags?: string[]; industry?: string };
}

export const ycLaunches: Adapter = {
  name: 'yc',
  feedUrl: 'https://www.ycombinator.com/launches',
  parse(body) {
    const hits = (JSON.parse(body) as { hits: YcHit[] }).hits.filter((h) => h.company?.url);
    const max = Math.max(1, ...hits.map((h) => h.total_vote_count ?? 0));
    return hits.map((h) => ({
      source: 'yc',
      name: h.company!.name,
      url: h.company!.url!,
      sourceUrl: h.search_path ?? 'https://www.ycombinator.com/launches',
      category: guessCategory(
        `${(h.company!.tags ?? []).join(' ')} ${h.company!.industry ?? ''} ${h.tagline ?? ''}`,
      ),
      platform: 'web' as const,
      popularity: 0.1 + 0.9 * ((h.total_vote_count ?? 0) / max),
      meta: { title: h.title, tagline: h.tagline },
    }));
  },
};

export const awwwards: Adapter = {
  name: 'awwwards',
  feedUrl: 'https://www.awwwards.com/websites/sites_of_the_day/',
  parse(html) {
    const seen = new Set<string>();
    const out: Candidate[] = [];
    for (const m of html.matchAll(
      /<a[^>]*aria-label="([^"]+)"[^>]*href="(\/sites\/[a-z0-9-]+)"/g,
    )) {
      const path = m[2]!;
      if (seen.has(path)) continue;
      seen.add(path);
      out.push({
        source: 'awwwards',
        name: decode(m[1]!),
        url: null,
        sourceUrl: `https://www.awwwards.com${path}`,
        category: 'design',
        platform: 'web',
        popularity: 0,
      });
    }
    return out.map((c, i) => ({ ...c, popularity: rankPopularity(i, out.length) }));
  },
};

/** Awwwards detail pages carry the real site in the "Visit Site" button. */
export function awwwardsSiteUrl(html: string): string | null {
  const i = html.indexOf('Visit Site');
  if (i < 0) return null;
  const a = html.lastIndexOf('<a', i);
  return /href="(https?:\/\/[^"]+)"/.exec(html.slice(a, i))?.[1] ?? null;
}

export const siteInspire: Adapter = {
  name: 'siteinspire',
  feedUrl: 'https://www.siteinspire.com/',
  parse(html) {
    const out: Candidate[] = [];
    const seen = new Set<string>();
    for (const m of html.matchAll(
      /<a[^>]*href="(\/websites\/[0-9]+-[a-z0-9-]+)"[^>]*>([\s\S]*?)<\/a>/g,
    )) {
      if (seen.has(m[1]!)) continue;
      seen.add(m[1]!);
      const name = decode(m[2]!.replace(/<[^>]+>/g, '')) || m[1]!.replace(/^\/websites\/\d+-/, '');
      out.push({
        source: 'siteinspire',
        name,
        url: null,
        sourceUrl: `https://www.siteinspire.com${m[1]}`,
        category: 'design',
        platform: 'web',
        popularity: 0,
      });
    }
    return out.map((c, i) => ({ ...c, popularity: rankPopularity(i, out.length) }));
  },
};

interface AppleFeed {
  feed: {
    results: {
      id: string;
      name: string;
      artistName: string;
      url: string;
      genres?: { name: string }[];
    }[];
  };
}

export const appStore: Adapter = {
  name: 'appstore',
  feedUrl: 'https://rss.marketingtools.apple.com/api/v2/us/apps/top-free/50/apps.json',
  parse(body) {
    const results = (JSON.parse(body) as AppleFeed).feed.results;
    return results.map((r, i) => ({
      source: 'appstore',
      name: r.name,
      url: null,
      sourceUrl: r.url,
      category: guessCategory(`${r.name} ${(r.genres ?? []).map((g) => g.name).join(' ')}`),
      platform: 'ios' as const,
      popularity: rankPopularity(i, results.length),
      meta: { appStoreId: r.id, developer: r.artistName },
    }));
  },
};

export const googlePlay: Adapter = {
  name: 'googleplay',
  feedUrl: 'https://play.google.com/store/apps?hl=en&gl=US',
  parse(html) {
    const ids: string[] = [];
    for (const m of html.matchAll(/details\?id=([a-zA-Z0-9._]+)/g))
      if (!ids.includes(m[1]!)) ids.push(m[1]!);
    return ids.map((id, i) => ({
      source: 'googleplay',
      name: id,
      url: null,
      sourceUrl: `https://play.google.com/store/apps/details?id=${id}`,
      category: guessCategory(id.replace(/\./g, ' ')),
      platform: 'android' as const,
      popularity: rankPopularity(i, ids.length),
      meta: { packageId: id },
    }));
  },
};

export const ADAPTERS: Adapter[] = [
  productHunt,
  showHn,
  ycLaunches,
  awwwards,
  siteInspire,
  appStore,
  googlePlay,
];
