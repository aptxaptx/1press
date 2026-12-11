/**
 * SEO hubs (section 25, P5-01): screen types, screen type by category, UI elements, flow types
 * and app comparisons. Every hub is real library data; hubs under 6 items are noindex.
 */
import type { Sql } from '@1press/db';
import { asAnon, num } from '@/lib/community/db';
import { EMPTY_QUERY } from '@/lib/library/params';
import { searchLibrary, viewThumb, type ScreenCard } from '@/lib/library/queries';

export const MIN_INDEXABLE = 6;
export const HUB_SIZE = 36;

export type HubKind = 'screen_type' | 'ui_element' | 'flow_type' | 'category';

export interface Term {
  slug: string;
  name: string;
}

export interface HubLink extends Term {
  href: string;
  count: number;
}

export interface ScreenHub {
  term: Term;
  category: Term | null;
  items: ScreenCard[];
  total: number;
  /** Most frequent apps among the items, for titles ("from Stripe, Linear and more"). */
  topApps: string[];
  related: HubLink[];
  categories: HubLink[];
}

export function hubHref(kind: HubKind, slug: string, category?: string): string {
  if (kind === 'screen_type')
    return category ? `/examples/${slug}/${category}` : `/examples/${slug}`;
  if (kind === 'ui_element') return `/ui-elements/${slug}`;
  if (kind === 'flow_type') return `/flows/type/${slug}`;
  return `/library?category=${slug}`;
}

const SLUG = /^[a-z0-9-]{1,60}$/;

async function term(sql: Sql, kind: HubKind, slug: string): Promise<Term | null> {
  // "other" is the tagger's catch-all, not a kind of screen anyone searches for.
  if (!SLUG.test(slug) || slug === 'other') return null;
  const [row] = await sql<Term[]>`
    select slug, name from taxonomy where kind = ${kind} and slug = ${slug} and slug not like 'group-%'`;
  return row ?? null;
}

/** "Pricing" -> "pricing page", "Sign in" -> "sign in page": how people search for a screen type. */
export function searchPhrase(name: string, kind: HubKind = 'screen_type'): string {
  const n = name.toLowerCase();
  if (kind === 'screen_type') return /\b(page|screen)$/.test(n) ? n : `${n} page`;
  if (kind === 'flow_type') return /\bflow$/.test(n) ? n : `${n} flow`;
  return n;
}

function topApps(items: ScreenCard[]): string[] {
  const counts = new Map<string, number>();
  for (const c of items) counts.set(c.appName, (counts.get(c.appName) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n);
}

/** Screen type hub, optionally narrowed to one category. */
export async function screenTypeHub(type: string, category?: string): Promise<ScreenHub | null> {
  const meta = await asAnon(async (sql) => {
    const t = await term(sql, 'screen_type', type);
    const c = category ? await term(sql, 'category', category) : null;
    if (!t || (category && !c)) return null;
    const categories = await sql<{ slug: string; name: string; count: unknown }[]>`
      select tx.slug, tx.name, count(*) as count
      from library_pages l join apps a on a.id = l.app_id
      join taxonomy tx on tx.kind = 'category' and tx.slug = a.category
      where l.preferred and l.screen_type = ${type}
      group by tx.slug, tx.name order by count(*) desc, tx.name`;
    const related = await sql<{ slug: string; name: string; count: unknown }[]>`
      select tx.slug, tx.name, count(*) as count
      from library_pages l join taxonomy tx on tx.kind = 'screen_type' and tx.slug = l.screen_type
      where l.preferred and l.screen_type <> ${type} and l.screen_type <> 'other'
      group by tx.slug, tx.name having count(*) >= ${MIN_INDEXABLE}
      order by count(*) desc limit 12`;
    return {
      t,
      c,
      categories: categories.map((r) => ({
        slug: r.slug,
        name: r.name,
        count: num(r.count),
        href: hubHref('screen_type', type, r.slug),
      })),
      related: related.map((r) => ({
        slug: r.slug,
        name: r.name,
        count: num(r.count),
        href: hubHref('screen_type', r.slug),
      })),
    };
  });
  if (!meta) return null;
  const page = await searchLibrary(
    { ...EMPTY_QUERY, type, category: category ?? null, sort: 'trending' },
    HUB_SIZE,
  );
  return {
    term: meta.t,
    category: meta.c,
    items: page.items,
    total: page.total,
    topApps: topApps(page.items),
    related: meta.related,
    categories: meta.categories,
  };
}

/** UI element hub. */
export async function elementHub(element: string): Promise<ScreenHub | null> {
  const meta = await asAnon(async (sql) => {
    const t = await term(sql, 'ui_element', element);
    if (!t) return null;
    const related = await sql<{ slug: string; name: string; count: unknown }[]>`
      select tx.slug, tx.name, count(*) as count
      from library_pages l, unnest(l.ui_elements) e
      join taxonomy tx on tx.kind = 'ui_element' and tx.slug = e
      where l.preferred and e <> ${element}
        and ${element} = any(l.ui_elements)
      group by tx.slug, tx.name order by count(*) desc limit 12`;
    return {
      t,
      related: related.map((r) => ({
        slug: r.slug,
        name: r.name,
        count: num(r.count),
        href: hubHref('ui_element', r.slug),
      })),
    };
  });
  if (!meta) return null;
  const page = await searchLibrary({ ...EMPTY_QUERY, element, sort: 'trending' }, HUB_SIZE);
  return {
    term: meta.t,
    category: null,
    items: page.items,
    total: page.total,
    topApps: topApps(page.items),
    related: meta.related,
    categories: [],
  };
}

export interface FlowCard {
  slug: string;
  name: string;
  appName: string;
  appSlug: string;
  steps: number;
  thumbs: string[];
  alt: string;
}

export interface FlowHub {
  term: Term;
  flows: FlowCard[];
  topApps: string[];
  related: HubLink[];
}

export async function flowTypeHub(flowType: string): Promise<FlowHub | null> {
  return asAnon(async (sql) => {
    const t = await term(sql, 'flow_type', flowType);
    if (!t) return null;
    const rows = await sql<
      {
        slug: string;
        name: string;
        app_name: string;
        app_slug: string;
        steps: unknown;
        thumbs: (string | null)[];
      }[]
    >`
      select f.slug, f.name, a.name as app_name, a.slug as app_slug,
        coalesce(array_length(f.screen_ids, 1), 0) as steps,
        array(select coalesce(s.thumb_url, s.image_url) from unnest(f.screen_ids) with ordinality u(id, n)
              join screens s on s.id = u.id order by u.n limit 4) as thumbs
      from flows f join apps a on a.id = f.app_id and a.status = 'published'
      where f.flow_type = ${flowType}
      order by a.name, f.name limit 60`;
    const related = await sql<{ slug: string; name: string; count: unknown }[]>`
      select tx.slug, tx.name, count(*) as count from flows f
      join taxonomy tx on tx.kind = 'flow_type' and tx.slug = f.flow_type
      where f.flow_type <> ${flowType}
      group by tx.slug, tx.name order by count(*) desc limit 12`;
    const flows = rows.map((r) => ({
      slug: r.slug,
      name: r.name,
      appName: r.app_name,
      appSlug: r.app_slug,
      steps: num(r.steps),
      thumbs: r.thumbs.filter((x): x is string => !!x).map(viewThumb),
      alt: `${r.app_name} ${searchPhrase(t.name, 'flow_type')}, ${num(r.steps)} steps`,
    }));
    return {
      term: t,
      flows,
      topApps: [...new Set(flows.map((f) => f.appName))],
      related: related.map((r) => ({
        slug: r.slug,
        name: r.name,
        count: num(r.count),
        href: hubHref('flow_type', r.slug),
      })),
    };
  });
}

/** Terms with enough items to be worth a static page (generateStaticParams). */
export async function hubTerms(kind: HubKind): Promise<{ slug: string; category?: string }[]> {
  return asAnon(async (sql) => {
    if (kind === 'screen_type')
      return sql<{ slug: string }[]>`
        select l.screen_type as slug from library_pages l
        where l.preferred and l.screen_type is not null and l.screen_type <> 'other'
        group by 1 having count(*) >= 1`;
    if (kind === 'ui_element')
      return sql<{ slug: string }[]>`
        select e as slug from library_pages l, unnest(l.ui_elements) e
        join taxonomy tx on tx.kind = 'ui_element' and tx.slug = e
        where l.preferred group by e having count(*) >= 1`;
    if (kind === 'flow_type')
      return sql<{ slug: string }[]>`
        select flow_type as slug from flows where flow_type is not null group by 1`;
    return sql<{ slug: string; category: string }[]>`
      select l.screen_type as slug, a.category from library_pages l join apps a on a.id = l.app_id
      where l.preferred and l.screen_type is not null and l.screen_type <> 'other' and a.category is not null
      group by 1, 2`;
  }).catch(() => []);
}

/** "42 pricing page examples from Stripe, Linear and more" */
export function hubTitle(
  count: number,
  phrase: string,
  apps: string[],
  suffix = 'examples',
): string {
  const from = apps.slice(0, 2);
  const tail =
    from.length === 0
      ? ''
      : ` from ${from.join(apps.length > 2 ? ', ' : ' and ')}${apps.length > 2 ? ' and more' : ''}`;
  return `${count} ${phrase} ${suffix}${tail}`;
}

/** The biggest indexable hubs, for the home page and the library (P5-07 internal linking). */
export async function popularHubs(limit = 10): Promise<HubLink[]> {
  return asAnon(async (sql) => {
    const rows = await sql<{ kind: HubKind; slug: string; name: string; count: unknown }[]>`
      (select 'screen_type'::text as kind, tx.slug, tx.name, count(*) as count
        from library_pages l join taxonomy tx on tx.kind = 'screen_type' and tx.slug = l.screen_type
        where l.preferred and l.screen_type <> 'other'
        group by tx.slug, tx.name having count(*) >= ${MIN_INDEXABLE})
      union all
      (select 'flow_type', tx.slug, tx.name, count(*) from flows f
        join taxonomy tx on tx.kind = 'flow_type' and tx.slug = f.flow_type
        group by tx.slug, tx.name having count(*) >= ${MIN_INDEXABLE})
      union all
      (select 'ui_element', tx.slug, tx.name, count(*)
        from library_pages l, unnest(l.ui_elements) e
        join taxonomy tx on tx.kind = 'ui_element' and tx.slug = e
        where l.preferred group by tx.slug, tx.name having count(*) >= ${MIN_INDEXABLE})
      order by count desc`;
    const pick = (kind: HubKind, n: number) => rows.filter((r) => r.kind === kind).slice(0, n);
    return [...pick('screen_type', limit), ...pick('flow_type', 3), ...pick('ui_element', 4)].map(
      (r) => ({
        slug: r.slug,
        name:
          r.kind === 'screen_type'
            ? searchPhrase(r.name)
            : r.kind === 'flow_type'
              ? searchPhrase(r.name, 'flow_type')
              : r.name.toLowerCase(),
        count: num(r.count),
        href: hubHref(r.kind, r.slug),
      }),
    );
  }).catch(() => []);
}

export interface ElementCrop {
  id: string;
  screenId: string;
  imageUrl: string;
  width: number;
  height: number;
  appName: string;
}

/**
 * Close-up crops of one UI element (written by the Explorer, P4-05), one per app, from current
 * published screens. Each links to its screen.
 */
export async function elementCrops(element: string, limit = 8): Promise<ElementCrop[]> {
  const rows = await asAnon(
    (sql) => sql<
      {
        id: string;
        screen_id: string;
        image_url: string;
        w: unknown;
        h: unknown;
        app_name: string;
      }[]
    >`
      select * from (
        select distinct on (a.id) c.id, c.screen_id, c.image_url, c.bbox->>'w' as w, c.bbox->>'h' as h,
          a.name as app_name, s.taste_score
        from element_crops c
        join screens s on s.id = c.screen_id
        join apps a on a.id = s.app_id
        where c.element_type = ${element} and s.status = 'published' and s.superseded_at is null
          and (c.bbox->>'w')::int > 0 and (c.bbox->>'h')::int > 0
        order by a.id, s.taste_score desc nulls last, c.created_at desc
      ) x order by taste_score desc nulls last, app_name limit ${limit}`,
  );
  return rows.map((r) => ({
    id: r.id,
    screenId: r.screen_id,
    imageUrl: r.image_url,
    width: num(r.w),
    height: num(r.h),
    appName: r.app_name,
  }));
}

export interface FlowTypeEntry extends HubLink {
  apps: string[];
}

/** Every flow type with published flows, biggest first, for the /flows index. */
export async function flowTypeIndex(): Promise<FlowTypeEntry[]> {
  return asAnon(async (sql) => {
    const rows = await sql<{ slug: string; name: string; count: unknown; apps: string[] }[]>`
      select tx.slug, tx.name, count(*) as count,
        (array_agg(distinct a.name order by a.name))[1:3] as apps
      from flows f
      join apps a on a.id = f.app_id and a.status = 'published'
      join taxonomy tx on tx.kind = 'flow_type' and tx.slug = f.flow_type
      group by tx.slug, tx.name order by count(*) desc, tx.name`;
    return rows.map((r) => ({
      slug: r.slug,
      name: r.name,
      count: num(r.count),
      href: hubHref('flow_type', r.slug),
      apps: r.apps ?? [],
    }));
  }).catch(() => []);
}
