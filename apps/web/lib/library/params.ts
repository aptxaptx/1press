/**
 * Library URL state (section 11): every filter, sort and grouping lives in the query string so
 * any view is shareable. Pure and browser-safe.
 */

export const SORTS = ['relevance', 'trending', 'new', 'pulled'] as const;
export type Sort = (typeof SORTS)[number];
export const GROUPS = ['none', 'app'] as const;
export type Group = (typeof GROUPS)[number];
export const PLATFORMS = ['web', 'ios', 'android'] as const;
export type Platform = (typeof PLATFORMS)[number];
export const THEMES = ['light', 'dark'] as const;

export interface LibraryQuery {
  q: string;
  platform: Platform | null;
  type: string | null;
  element: string | null;
  flow: string | null;
  category: string | null;
  style: string | null;
  color: string | null;
  app: string | null;
  theme: 'light' | 'dark' | null;
  sort: Sort;
  group: Group;
  page: number;
}

export const FILTER_KEYS = [
  'platform',
  'type',
  'element',
  'flow',
  'category',
  'style',
  'color',
  'app',
  'theme',
] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];

export const EMPTY_QUERY: LibraryQuery = {
  q: '',
  platform: null,
  type: null,
  element: null,
  flow: null,
  category: null,
  style: null,
  color: null,
  app: null,
  theme: null,
  sort: 'trending',
  group: 'none',
  page: 1,
};

type Raw = Record<string, string | string[] | undefined> | URLSearchParams;

function get(raw: Raw, key: string): string | null {
  const v = raw instanceof URLSearchParams ? raw.get(key) : raw[key];
  const s = Array.isArray(v) ? v[0] : v;
  return s == null ? null : s.trim();
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const slug = (v: string | null) => (v && SLUG.test(v.toLowerCase()) ? v.toLowerCase() : null);
const oneOf = <T extends string>(list: readonly T[], v: string | null): T | null =>
  v && (list as readonly string[]).includes(v) ? (v as T) : null;

/** "#5B45E0", "5b45e0" or "5b4" -> "#5b45e0"; anything else -> null. */
export function normalizeHex(v: string | null): string | null {
  if (!v) return null;
  const h = v.replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{6}$/.test(h)) return `#${h}`;
  if (/^[0-9a-f]{3}$/.test(h)) return `#${[...h].map((c) => c + c).join('')}`;
  return null;
}

/** Parse search params into a valid query; unknown or malformed values are dropped. */
export function parseQuery(raw: Raw): LibraryQuery {
  const q = (get(raw, 'q') ?? '').slice(0, 200);
  const page = Math.min(Math.max(Number.parseInt(get(raw, 'page') ?? '1', 10) || 1, 1), 500);
  return {
    q,
    platform: oneOf(PLATFORMS, get(raw, 'platform')),
    type: slug(get(raw, 'type')),
    element: slug(get(raw, 'element')),
    flow: slug(get(raw, 'flow')),
    category: slug(get(raw, 'category')),
    style: slug(get(raw, 'style')),
    color: normalizeHex(get(raw, 'color')),
    app: slug(get(raw, 'app')),
    theme: oneOf(THEMES, get(raw, 'theme')),
    sort: oneOf(SORTS, get(raw, 'sort')) ?? (q ? 'relevance' : 'trending'),
    group: oneOf(GROUPS, get(raw, 'group')) ?? 'none',
    page,
  };
}

/** Serialize to a minimal, stable query string (defaults omitted, fixed key order). */
export function toSearch(query: Partial<LibraryQuery>): string {
  const q = { ...EMPTY_QUERY, ...query };
  const p = new URLSearchParams();
  if (q.q) p.set('q', q.q);
  for (const k of FILTER_KEYS) {
    const v = q[k];
    if (v) p.set(k, k === 'color' ? v.replace('#', '') : v);
  }
  const defaultSort: Sort = q.q ? 'relevance' : 'trending';
  if (q.sort !== defaultSort) p.set('sort', q.sort);
  if (q.group !== 'none') p.set('group', q.group);
  if (q.page > 1) p.set('page', String(q.page));
  const s = p.toString();
  return s ? `?${s}` : '';
}

/** A copy of the query with one change; filters reset paging. */
export function withChange(query: LibraryQuery, change: Partial<LibraryQuery>): LibraryQuery {
  return { ...query, page: 1, ...change };
}

export function activeFilters(query: LibraryQuery): { key: FilterKey; value: string }[] {
  return FILTER_KEYS.flatMap((key) => (query[key] ? [{ key, value: query[key]! }] : []));
}

/** Canonical URL for a filtered view: hubs own single-filter views (section 25). */
export function isIndexable(query: LibraryQuery): boolean {
  return !query.q && activeFilters(query).length === 0 && query.page === 1;
}

/**
 * Where a filtered or sorted library view should point crawlers (P5-06): one screen type (and
 * optionally a category), one UI element or one flow type maps to its SEO hub; everything else
 * to /library. Sort, grouping, theme and page never change the canonical.
 */
export function libraryCanonical(query: LibraryQuery): string {
  if (query.q) return '/library';
  const f: string[] = activeFilters(query)
    .map((x) => x.key)
    .filter((k) => k !== 'theme');
  const only = (...keys: string[]) => f.length === keys.length && keys.every((k) => f.includes(k));
  if (query.type && only('type')) return `/examples/${query.type}`;
  if (query.type && query.category && only('type', 'category'))
    return `/examples/${query.type}/${query.category}`;
  if (query.element && only('element')) return `/ui-elements/${query.element}`;
  if (query.flow && only('flow')) return `/flows/type/${query.flow}`;
  return '/library';
}
