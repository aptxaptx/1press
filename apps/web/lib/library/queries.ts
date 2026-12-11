import type { Sql } from '@1press/db';
import { asAnon, num } from '@/lib/community/db';
import type { LibraryQuery } from './params';

export const PAGE_SIZE = 36;
/** Colors within this RGB distance count as a match for color search. */
export const COLOR_RADIUS = 60;

export interface ScreenCard {
  id: string;
  title: string;
  appSlug: string;
  appName: string;
  screenType: string | null;
  platform: string;
  theme: string;
  /** Viewport-sized crop for the card (small). */
  thumbUrl: string;
  /** Full-page capture, loaded only for the hover preview. */
  fullUrl: string;
  blur: string | null;
  width: number;
  height: number;
  pulls: number;
  altText: string;
}

export interface LibraryPage {
  items: ScreenCard[];
  total: number;
  hasMore: boolean;
}

/** Plain-language query to an OR tsquery, so "dark pricing page with yearly toggle" ranks by overlap. */
const orQuery = (sql: Sql, q: string) =>
  sql`nullif(replace(plainto_tsquery('english', ${q})::text, '&', '|'), '')::tsquery`;

/** The engine writes a viewport crop next to each full capture: -full[-640].webp -> -view[-640].webp. */
export function viewThumb(url: string): string {
  return url.replace(/-full(-\d+)?\.webp$/, '-view$1.webp');
}

function cardFrom(r: Record<string, unknown>): ScreenCard {
  const appName = String(r.app_name);
  const type = (r.screen_type as string | null) ?? null;
  return {
    id: String(r.id),
    title: String(r.title ?? `${appName} ${type ?? 'screen'}`),
    appSlug: String(r.app_slug),
    appName,
    screenType: type,
    platform: String(r.platform),
    theme: String(r.theme),
    thumbUrl: viewThumb(String(r.thumb_url ?? r.image_url)),
    fullUrl: String(r.thumb_url ?? r.image_url),
    blur: (r.blur_data_url as string | null) ?? null,
    width: num(r.width),
    height: num(r.height),
    pulls: num(r.pulls),
    altText: String(r.alt_text ?? r.title ?? `${appName} screen`),
  };
}

const CARD_COLUMNS = (sql: Sql) => sql`
  l.id, l.title, l.screen_type, l.platform, l.theme, l.thumb_url, l.image_url, l.blur_data_url,
  l.width, l.height, l.alt_text, a.slug as app_slug, a.name as app_name,
  coalesce(st.pulls, 0) as pulls`;

/** Library search: filters, full-text relevance, sort and paging over one card per page. */
export function searchLibrary(query: LibraryQuery, pageSize = PAGE_SIZE): Promise<LibraryPage> {
  return asAnon(async (sql) => {
    const q = query.q.trim();
    const tsq = q ? orQuery(sql, q) : null;
    const where = [
      query.theme ? sql`l.theme = ${query.theme}` : sql`l.preferred`,
      query.platform ? sql`l.platform = ${query.platform}` : null,
      query.type ? sql`l.screen_type = ${query.type}` : null,
      query.element ? sql`${query.element} = any(l.ui_elements)` : null,
      query.style ? sql`${query.style} = any(l.styles)` : null,
      query.category ? sql`a.category = ${query.category}` : null,
      query.app ? sql`a.slug = ${query.app}` : null,
      query.color
        ? sql`exists (select 1 from unnest(l.colors) c where hex_dist(c, ${query.color}) <= ${COLOR_RADIUS})`
        : null,
      query.flow
        ? sql`exists (select 1 from flows f join screens fs on fs.id = any(f.screen_ids)
            where f.flow_type = ${query.flow} and fs.app_id = l.app_id
              and coalesce(fs.page_url, fs.id::text) = coalesce(l.page_url, l.id::text))`
        : null,
      tsq
        ? sql`(l.search @@ ${tsq} or a.name ilike ${'%' + q + '%'}
            or (coalesce(l.title, '') || ' ' || coalesce(l.summary, '')) % ${q})`
        : null,
    ].filter(Boolean);
    const whereSql = where.reduce((acc, w) => sql`${acc} and ${w}`, sql`true`);
    const rank = tsq
      ? sql`ts_rank_cd(l.search, ${tsq}) + similarity(coalesce(l.title, ''), ${q})
          + case when a.name ilike ${q} then 1 else 0 end`
      : sql`0`;
    const order =
      query.sort === 'new'
        ? sql`l.captured_at desc`
        : query.sort === 'pulled'
          ? sql`coalesce(st.pulls, 0) desc, l.taste_score desc nulls last`
          : query.sort === 'relevance' && tsq
            ? sql`rank desc, l.taste_score desc nulls last`
            : sql`coalesce(tr.score, 0) desc, l.taste_score desc nulls last, l.captured_at desc`;
    const groupFirst = query.group === 'app' ? sql`a.name, ` : sql``;
    const offset = (query.page - 1) * pageSize;
    const rows = await sql`
      select ${CARD_COLUMNS(sql)}, ${rank} as rank, count(*) over () as total
      from library_pages l
      join apps a on a.id = l.app_id
      left join item_stats st on st.item_type = 'screen' and st.item_id = l.id
      left join trending_items tr on tr.item_type = 'screen' and tr.item_id = l.id
      where ${whereSql}
      order by ${groupFirst}${order}, l.id
      limit ${pageSize} offset ${offset}`;
    const total = rows.length ? num(rows[0]!.total) : 0;
    return { items: rows.map(cardFrom), total, hasMore: offset + rows.length < total };
  });
}

export interface Facet {
  slug: string;
  name: string;
  count: number;
}

export interface Facets {
  type: Facet[];
  element: Facet[];
  flow: Facet[];
  category: Facet[];
  style: Facet[];
  app: Facet[];
  platform: Facet[];
}

/** Filter options with counts, from what the library actually holds. */
export function libraryFacets(): Promise<Facets> {
  return asAnon(async (sql) => {
    const tax = (kind: string, col: ReturnType<Sql>) => sql`
      select v as slug, coalesce(t.name, initcap(replace(v, '-', ' '))) as name, count(*)::int as count
      from (${col}) x(v) left join taxonomy t on t.kind = ${kind} and t.slug = x.v
      group by v, t.name order by count desc, name`;
    const light = sql`select * from library_pages where preferred`;
    const [type, element, style, category, app, platform, flow] = await Promise.all([
      sql`${tax('screen_type', sql`select screen_type from (${light}) l where screen_type is not null`)}`,
      sql`${tax('ui_element', sql`select unnest(ui_elements) from (${light}) l`)}`,
      sql`${tax('style', sql`select unnest(styles) from (${light}) l`)}`,
      sql`${tax('category', sql`select a.category from (${light}) l join apps a on a.id = l.app_id where a.category is not null`)}`,
      sql`select a.slug, a.name, count(*)::int as count from (${light}) l join apps a on a.id = l.app_id group by a.slug, a.name order by a.name`,
      sql`select platform as slug, platform as name, count(*)::int as count from (${light}) l group by platform order by count desc`,
      sql`${tax('flow_type', sql`select flow_type from flows where flow_type is not null`)}`,
    ]);
    const f = (rows: Record<string, unknown>[]): Facet[] =>
      rows.map((r) => ({ slug: String(r.slug), name: String(r.name), count: num(r.count) }));
    return {
      type: f(type),
      element: f(element),
      style: f(style),
      category: f(category),
      app: f(app),
      platform: f(platform),
      flow: f(flow),
    };
  });
}
