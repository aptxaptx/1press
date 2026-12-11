import { asAnon, num } from '@/lib/community/db';
import { parseQuery } from './params';
import { searchLibrary, viewThumb } from './queries';

export type QuickKind = 'screen' | 'pattern' | 'app';
export interface QuickResult {
  kind: QuickKind;
  id: string;
  title: string;
  subtitle: string;
  href: string;
  thumb: string | null;
}
export interface QuickResponse {
  q: string;
  results: QuickResult[];
  source: 'rust' | 'postgres';
  ms: number;
}

const SEARCH_API = process.env.SEARCH_API_URL ?? process.env.MCP_URL ?? '';
const RUST_TIMEOUT_MS = 350;

type RustHit = {
  id: string;
  title: string | null;
  app: { slug: string; name: string };
  screen_type: string | null;
  thumbnail_url: string;
};

/** Screens from the Rust service when it is configured and quick; null means fall back. */
async function rustScreens(q: string, limit: number): Promise<QuickResult[] | null> {
  if (!SEARCH_API) return null;
  try {
    const url = `${SEARCH_API.replace(/\/$/, '')}/v1/search?theme=light&limit=${limit}&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(RUST_TIMEOUT_MS),
      headers: { accept: 'application/json' },
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { items: RustHit[] };
    return body.items.map((h) => ({
      kind: 'screen',
      id: h.id,
      title: h.title ?? `${h.app.name} ${h.screen_type ?? 'screen'}`,
      subtitle: h.app.name,
      href: `/screens/${h.id}`,
      thumb: viewThumb(h.thumbnail_url),
    }));
  } catch {
    return null;
  }
}

async function pgScreens(q: string, limit: number): Promise<QuickResult[]> {
  const page = await searchLibrary(parseQuery({ q }), limit);
  return page.items.map((c) => ({
    kind: 'screen',
    id: c.id,
    title: c.title,
    subtitle: c.appName,
    href: `/screens/${c.id}`,
    thumb: c.thumbUrl,
  }));
}

/** Patterns and apps whose names match, straight from Postgres (small tables). */
function namedItems(q: string): Promise<QuickResult[]> {
  return asAnon(async (sql) => {
    const like = `%${q.replace(/[%_\\]/g, '\\$&')}%`;
    const [patterns, apps] = await Promise.all([
      sql`select p.slug, p.title, a.name as app_name, s.thumb_url
          from patterns p join screens s on s.id = p.screen_id join apps a on a.id = s.app_id
          where p.status = 'published' and (p.title ilike ${like} or p.search @@ plainto_tsquery('english', ${q}))
          order by p.featured_at desc nulls last, p.title limit 3`,
      sql`select a.slug, a.name, a.category, count(s.id) as screens
          from apps a left join screens s on s.app_id = a.id and s.status = 'published'
          where a.status = 'published' and a.name ilike ${like}
          group by a.id order by a.name limit 3`,
    ]);
    return [
      ...apps.map((a) => ({
        kind: 'app' as const,
        id: String(a.slug),
        title: String(a.name),
        subtitle: `App · ${num(a.screens)} screens`,
        href: `/a/${a.slug}`,
        thumb: null,
      })),
      ...patterns.map((p) => ({
        kind: 'pattern' as const,
        id: String(p.slug),
        title: String(p.title),
        subtitle: `Pattern · ${p.app_name}`,
        href: `/p/${p.slug}`,
        thumb: p.thumb_url ? viewThumb(String(p.thumb_url)) : null,
      })),
    ];
  });
}

/** Log the query for search quality and the Explorer backlog (zero results). */
function logQuery(q: string, count: number): void {
  asAnon(
    (sql) =>
      sql`insert into search_queries (query, filters, result_count) values (${q}, '{}', ${count})`,
  ).catch(() => undefined);
}

export async function quickSearch(raw: string, limit = 6): Promise<QuickResponse> {
  const started = performance.now();
  const q = raw.trim().slice(0, 200);
  if (!q) return { q, results: [], source: 'postgres', ms: 0 };
  const [rust, named] = await Promise.all([rustScreens(q, limit), namedItems(q)]);
  const screens = rust ?? (await pgScreens(q, limit));
  const results = [...named, ...screens];
  logQuery(q, results.length);
  return {
    q,
    results,
    source: rust ? 'rust' : 'postgres',
    ms: Math.round(performance.now() - started),
  };
}
