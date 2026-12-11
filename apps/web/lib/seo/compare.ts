/** /compare/[a]-vs-[b] (section 10 Compare, section 25): the same screens from two apps. */
import { asAnon, num } from '@/lib/community/db';
import { viewThumb } from '@/lib/library/queries';
import { MIN_INDEXABLE } from './hubs';

export interface CompareSide {
  slug: string;
  name: string;
  category: string | null;
  pages: number;
}

export interface CompareShot {
  id: string;
  thumb: string;
  alt: string;
}

export interface CompareRow {
  type: string;
  typeName: string;
  a: CompareShot;
  b: CompareShot;
}

export interface Comparison {
  a: CompareSide;
  b: CompareSide;
  rows: CompareRow[];
  flows: { type: string; typeName: string; a: string; b: string }[];
  indexable: boolean;
}

/** "linear-vs-jira" -> ["linear", "jira"]; app slugs may contain hyphens but never "-vs-". */
export function parsePair(pair: string): [string, string] | null {
  const parts = pair.split('-vs-');
  if (parts.length !== 2) return null;
  const [a, b] = parts as [string, string];
  const ok = (s: string) => /^[a-z0-9-]{1,60}$/.test(s);
  return ok(a) && ok(b) && a !== b ? [a, b] : null;
}

/** Canonical order is alphabetical, so a-vs-b and b-vs-a are one page. */
export function canonicalPair(a: string, b: string): string {
  return [a, b].sort().join('-vs-');
}

export async function comparison(aSlug: string, bSlug: string): Promise<Comparison | null> {
  return asAnon(async (sql) => {
    const apps = await sql<
      { id: string; slug: string; name: string; category: string | null; pages: unknown }[]
    >`
      select a.id, a.slug, a.name, a.category,
        (select count(*) from library_pages l where l.app_id = a.id and l.theme = 'light') as pages
      from apps a where a.slug in (${aSlug}, ${bSlug}) and a.status = 'published'`;
    const A = apps.find((x) => x.slug === aSlug);
    const B = apps.find((x) => x.slug === bSlug);
    if (!A || !B) return null;
    const shots = await sql<
      {
        app_id: string;
        screen_type: string;
        type_name: string;
        id: string;
        thumb: string;
        alt: string | null;
      }[]
    >`
      select distinct on (l.app_id, l.screen_type) l.app_id, l.screen_type, tx.name as type_name, l.id,
        coalesce(l.thumb_url, l.image_url) as thumb, l.alt_text as alt
      from library_pages l join taxonomy tx on tx.kind = 'screen_type' and tx.slug = l.screen_type
      where l.theme = 'light' and l.app_id in (${A.id}, ${B.id}) and l.screen_type <> 'other'
      order by l.app_id, l.screen_type, l.taste_score desc nulls last, l.captured_at desc`;
    const byType = new Map<string, { name: string; a?: CompareShot; b?: CompareShot }>();
    for (const s of shots) {
      const entry = byType.get(s.screen_type) ?? { name: s.type_name };
      const shot = {
        id: s.id,
        thumb: viewThumb(s.thumb),
        alt: s.alt ?? `${s.app_id === A.id ? A.name : B.name} ${s.type_name.toLowerCase()} page`,
      };
      if (s.app_id === A.id) entry.a = shot;
      else entry.b = shot;
      byType.set(s.screen_type, entry);
    }
    const rows: CompareRow[] = [...byType.entries()]
      .filter(([, v]) => v.a && v.b)
      .map(([type, v]) => ({ type, typeName: v.name, a: v.a!, b: v.b! }))
      .sort((x, y) => x.typeName.localeCompare(y.typeName));
    const flowRows = await sql<{ flow_type: string; type_name: string; a: string; b: string }[]>`
      select fa.flow_type, tx.name as type_name, min(fa.slug) as a, min(fb.slug) as b
      from flows fa join flows fb on fb.flow_type = fa.flow_type and fb.app_id = ${B.id}
      join taxonomy tx on tx.kind = 'flow_type' and tx.slug = fa.flow_type
      where fa.app_id = ${A.id} group by fa.flow_type, tx.name order by tx.name`;
    const side = (x: typeof A): CompareSide => ({
      slug: x.slug,
      name: x.name,
      category: x.category,
      pages: num(x.pages),
    });
    return {
      a: side(A),
      b: side(B),
      rows,
      flows: flowRows.map((f) => ({ type: f.flow_type, typeName: f.type_name, a: f.a, b: f.b })),
      indexable:
        rows.length + flowRows.length >= 3 && Math.min(num(A.pages), num(B.pages)) >= MIN_INDEXABLE,
    };
  });
}

/** Pairs worth a static page: apps in the same category, both with enough pages. */
export async function comparePairs(): Promise<string[]> {
  return asAnon(async (sql) => {
    const rows = await sql<{ a: string; b: string }[]>`
      with ok as (
        select a.slug, a.category from apps a
        where a.status = 'published' and a.category is not null
          and (select count(*) from library_pages l where l.app_id = a.id and l.theme = 'light') >= ${MIN_INDEXABLE}
      )
      select x.slug as a, y.slug as b from ok x join ok y on x.category = y.category and x.slug < y.slug`;
    return rows.map((r) => canonicalPair(r.a, r.b));
  }).catch(() => []);
}
