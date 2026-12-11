import type { Sql } from '@1press/db';
import { ADAPTERS, awwwardsSiteUrl, type Adapter, type Candidate, type FetchText } from './sources';

export * from './sources';

/**
 * Discover stage: read every source, resolve site URLs, merge duplicates across sources,
 * rank by popularity and category gaps, and upsert into explorer_candidates.
 */

const TRACKING = /^(utm_|ref$|ref_|via$|source$|fbclid$|gclid$)/;
const NOT_SITES =
  /(^|\.)(producthunt\.com|ycombinator\.com|awwwards\.com|siteinspire\.com|github\.com|twitter\.com|x\.com|apps\.apple\.com|play\.google\.com|youtube\.com|medium\.com)$/;

/** Canonical form used for dedupe: https, lowercase host without www, no tracking params, no trailing slash. */
export function normalizeUrl(input: string): string | null {
  let u: URL;
  try {
    u = new URL(input);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  u.protocol = 'https:';
  u.hostname = u.hostname.toLowerCase().replace(/^www\./, '');
  u.hash = '';
  for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
  u.port = '';
  const path = u.pathname.replace(/\/+$/, '');
  return `${u.origin}${path}${u.search}`;
}

/** Candidates that point at aggregators or code hosts are not apps to capture. */
export function isCapturableSite(url: string): boolean {
  try {
    return !NOT_SITES.test(new URL(url).hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Priority 0..1: popularity (merged across sources, with a bonus for appearing in several)
 * plus a category-gap boost so thin categories in the library fill first.
 */
export function priorityOf(
  popularity: number,
  sourceCount: number,
  category: string | null,
  coverage: Map<string, number>,
): number {
  const total = [...coverage.values()].reduce((a, b) => a + b, 0);
  const share = category && total > 0 ? (coverage.get(category) ?? 0) / total : 0;
  const gap = category ? 1 - Math.min(1, share * 4) : 0.3;
  const multi = Math.min(1, (sourceCount - 1) * 0.25);
  return Number((0.55 * popularity + 0.3 * gap + 0.15 * multi).toFixed(4));
}

export interface Merged {
  url: string;
  name: string;
  sources: string[];
  sourceUrls: string[];
  category: string | null;
  platform: Candidate['platform'];
  popularity: number;
  meta: Record<string, unknown>;
}

export function mergeCandidates(cands: (Candidate & { url: string })[]): Merged[] {
  const by = new Map<string, Merged>();
  for (const c of cands) {
    const key = normalizeUrl(c.url);
    if (!key || !isCapturableSite(key)) continue;
    const m = by.get(key);
    if (!m) {
      by.set(key, {
        url: key,
        name: c.name,
        sources: [c.source],
        sourceUrls: [c.sourceUrl],
        category: c.category,
        platform: c.platform,
        popularity: c.popularity,
        meta: { ...(c.meta ?? {}) },
      });
    } else {
      if (!m.sources.includes(c.source)) m.sources.push(c.source);
      if (!m.sourceUrls.includes(c.sourceUrl)) m.sourceUrls.push(c.sourceUrl);
      m.popularity = Math.max(m.popularity, c.popularity);
      m.category ??= c.category;
      m.meta = { ...c.meta, ...m.meta };
    }
  }
  return [...by.values()];
}

/** Find a final site URL for candidates that only carry a source page. */
export async function resolveCandidate(
  c: Candidate,
  fetchText: FetchText,
  resolveRedirect?: (url: string) => Promise<string | null>,
): Promise<string | null> {
  if (c.url) return c.url;
  if (c.source === 'awwwards' || c.source === 'siteinspire') {
    const html = await fetchText(c.sourceUrl).catch(() => '');
    return c.source === 'awwwards'
      ? awwwardsSiteUrl(html)
      : (/class="[^"]*visit[^"]*"[^>]*href="(https?:\/\/[^"]+)"/i.exec(html)?.[1] ?? null);
  }
  if (c.source === 'producthunt' && resolveRedirect) return resolveRedirect(c.sourceUrl);
  // App store candidates have no website in the feed; mobile capture (P4-08) uses the store id.
  return null;
}

export interface DiscoverReport {
  bySource: Record<string, { found: number; resolved: number; error?: string }>;
  upserted: number;
}

export interface DiscoverOptions {
  fetchText: FetchText;
  resolveRedirect?: (url: string) => Promise<string | null>;
  adapters?: Adapter[];
  /** Max detail-page lookups per source per run, to stay polite. */
  resolveLimit?: number;
}

export async function runDiscover(sql: Sql, opts: DiscoverOptions): Promise<DiscoverReport> {
  const report: DiscoverReport = { bySource: {}, upserted: 0 };
  const resolved: (Candidate & { url: string })[] = [];
  for (const a of opts.adapters ?? ADAPTERS) {
    const r = (report.bySource[a.name] = {
      found: 0,
      resolved: 0,
    } as DiscoverReport['bySource'][string]);
    let cands: Candidate[] = [];
    try {
      cands = a.parse(await opts.fetchText(a.feedUrl));
    } catch (e) {
      r.error = e instanceof Error ? e.message : String(e);
      continue;
    }
    r.found = cands.length;
    let lookups = 0;
    for (const c of cands) {
      if (!c.url && lookups++ >= (opts.resolveLimit ?? 20)) continue;
      const url = await resolveCandidate(c, opts.fetchText, opts.resolveRedirect).catch(() => null);
      if (url) {
        resolved.push({ ...c, url });
        r.resolved++;
      }
    }
  }
  resolved.push(...(await internalCandidates(sql)));

  const coverage = new Map<string, number>(
    (
      await sql<
        { category: string; n: number }[]
      >`select category, count(*)::int as n from public.apps where category is not null group by category`
    ).map((r) => [r.category, r.n]),
  );
  const known = new Set(
    (await sql<{ url: string }[]>`select url from public.apps`).map((r) => normalizeUrl(r.url)),
  );

  for (const m of mergeCandidates(resolved)) {
    if (known.has(m.url)) continue;
    const priority = priorityOf(m.popularity, m.sources.length, m.category, coverage);
    await sql`
      insert into public.explorer_candidates (url, name, sources, source_urls, category, platform, popularity, priority, meta)
      values (${m.url}, ${m.name}, ${m.sources}, ${m.sourceUrls}, ${m.category}, ${m.platform}, ${m.popularity}, ${priority}, ${sql.json(m.meta as never)})
      on conflict (url) do update set
        sources = (select array_agg(distinct s) from unnest(public.explorer_candidates.sources || excluded.sources) s),
        source_urls = (select array_agg(distinct s) from unnest(public.explorer_candidates.source_urls || excluded.source_urls) s),
        popularity = greatest(public.explorer_candidates.popularity, excluded.popularity),
        priority = excluded.priority, category = coalesce(public.explorer_candidates.category, excluded.category),
        last_seen = now()`;
    report.upserted++;
  }
  return report;
}

/** User submissions and zero-result searches (section 11, 21). */
async function internalCandidates(sql: Sql): Promise<(Candidate & { url: string })[]> {
  const subs = await sql<{ url: string; note: string | null; id: string }[]>`
    select id, url, note from public.submissions where status = 'pending' and app_id is null order by created_at desc limit 200`;
  const out: (Candidate & { url: string })[] = subs.map((s) => ({
    source: 'submission',
    name: new URL(s.url).hostname.replace(/^www\./, ''),
    url: s.url,
    sourceUrl: `submission:${s.id}`,
    category: null,
    platform: 'web',
    popularity: 0.6,
  }));
  return out;
}

/** Zero-result queries become backlog themes for curators and the category gap boost. */
export async function zeroResultThemes(
  sql: Sql,
  days = 14,
): Promise<{ query: string; n: number }[]> {
  return sql<{ query: string; n: number }[]>`
    select lower(query) as query, count(*)::int as n from public.search_queries
    where result_count = 0 and created_at > now() - make_interval(days => ${days})
    group by lower(query) order by n desc limit 50`;
}
