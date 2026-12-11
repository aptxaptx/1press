/**
 * Brand builder reads (P10-01 to P10-04). Every query runs through asViewer, so brands_own RLS
 * means a member only ever sees their own brands: another member's id simply returns null.
 */
import type { Sql } from '@1press/db';
import {
  buildBrand,
  colorsFromOptions,
  extractHexes,
  toDraftBrief,
  toSliders,
  toVariants,
  type Brand,
  type BrandInputs,
  type DraftBrief,
  type Sliders,
  type Variants,
} from './brandState';
import { asViewer } from './db';
import { currentUser } from './session';
import { UUID } from './systems';

export interface BrandRow extends BrandInputs {
  id: string;
  brief: DraftBrief;
  pickIds: string[];
  pickColors: string[];
  variants: Variants;
  sliders: Sliders;
  generatedAt: string | null;
  shippedAt: string | null;
  system: { id: string; slug: string; name: string; version: number | null } | null;
  /** True when this brand's system is the owner's active workspace system (MCP get_my_system). */
  active: boolean;
  updatedAt: string;
}

export interface BrandSummary {
  id: string;
  name: string;
  feel: string;
  generated: boolean;
  shipped: boolean;
  active: boolean;
  swatches: string[];
  updatedAt: string;
}

export interface PickOption {
  id: string;
  kind: 'pattern' | 'system';
  title: string;
  subtitle: string;
  imageUrl: string | null;
  colors: string[];
}

const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : d ? String(d) : null);

export async function brandById(sql: Sql, id: string, userId: string): Promise<BrandRow | null> {
  if (!UUID.test(id)) return null;
  const [r] = await sql<Record<string, unknown>[]>`
    select b.id, b.brief, b.taste_pick_ids, b.pick_colors, b.variants, b.sliders,
      b.generated_at, b.shipped_at, b.updated_at,
      s.id as system_id, s.slug as system_slug, s.name as system_name, v.version as system_version,
      (w.active_system_id is not null and w.active_system_id = b.system_id) as active
    from brands b
    left join systems s on s.id = b.system_id
    left join system_versions v on v.id = s.current_version_id
    left join workspaces w on w.user_id = ${userId}
    where b.id = ${id}`;
  if (!r) return null;
  return {
    id: String(r.id),
    brief: toDraftBrief(r.brief),
    pickIds: ((r.taste_pick_ids as string[] | null) ?? []).map(String),
    pickColors: ((r.pick_colors as string[] | null) ?? []).map(String),
    variants: toVariants(r.variants),
    sliders: toSliders(r.sliders),
    generatedAt: iso(r.generated_at),
    shippedAt: iso(r.shipped_at),
    system: r.system_id
      ? {
          id: String(r.system_id),
          slug: String(r.system_slug),
          name: String(r.system_name),
          version: r.system_version == null ? null : Number(r.system_version),
        }
      : null,
    active: Boolean(r.active),
    updatedAt: iso(r.updated_at) ?? '',
  };
}

export async function myBrands(sql: Sql, userId: string): Promise<BrandSummary[]> {
  const rows = await sql<Record<string, unknown>[]>`
    select b.id, b.brief, b.generated_at, b.shipped_at, b.updated_at, b.palette,
      (w.active_system_id is not null and w.active_system_id = b.system_id) as active
    from brands b
    left join workspaces w on w.user_id = b.owner_id
    where b.owner_id = ${userId}
    order by b.updated_at desc
    limit 50`;
  return rows.map((r) => {
    const brief = toDraftBrief(r.brief);
    const roles = (r.palette as { roles?: { light?: Record<string, string> } } | null)?.roles
      ?.light;
    return {
      id: String(r.id),
      name: brief.name || 'Untitled brand',
      feel: brief.feel,
      generated: r.generated_at != null,
      shipped: r.shipped_at != null,
      active: Boolean(r.active),
      swatches: roles
        ? ['canvas', 'ink', 'accent', 'accentSoft']
            .map((k) => roles[k])
            .filter((c): c is string => !!c)
        : [],
      updatedAt: iso(r.updated_at) ?? '',
    };
  });
}

/**
 * What a member can pick as taste: published patterns and public published systems. Colors come
 * from pattern tokens (falling back to the screen's extracted colors) or the system's light roles.
 */
export async function pickOptions(sql: Sql, ids?: string[]): Promise<PickOption[]> {
  const [patterns, systems] = await Promise.all([
    sql<Record<string, unknown>[]>`
      select p.id, p.title, p.tokens, sc.image_url, sc.colors, a.name as app_name
      from patterns p
      join screens sc on sc.id = p.screen_id
      left join apps a on a.id = sc.app_id
      where p.status = 'published' ${ids ? sql`and p.id in ${sql(ids)}` : sql``}
      order by p.featured_at desc nulls last, p.rubric_avg desc nulls last, p.created_at desc
      limit 80`,
    sql<Record<string, unknown>[]>`
      select s.id, s.name, s.description, v.tokens
      from systems s
      join system_versions v on v.id = s.current_version_id
      where s.visibility = 'public' and s.status = 'published'
        ${ids ? sql`and s.id in ${sql(ids)}` : sql``}
      order by s.updated_at desc
      limit 40`,
  ]);
  return [
    ...patterns.map((r) => {
      const fromTokens = extractHexes(r.tokens);
      return {
        id: String(r.id),
        kind: 'pattern' as const,
        title: String(r.title),
        subtitle: r.app_name ? `Pattern from ${String(r.app_name)}` : 'Pattern',
        imageUrl: (r.image_url as string | null) ?? null,
        colors: fromTokens.length ? fromTokens : extractHexes(r.colors),
      };
    }),
    ...systems.map((r) => {
      const tokens = r.tokens as { color?: { light?: Record<string, string> } } | null;
      const light = tokens?.color?.light ?? {};
      const ordered = ['accent', 'ink', 'canvas', 'surface', 'accent-soft']
        .map((k) => light[k])
        .filter((c): c is string => typeof c === 'string');
      return {
        id: String(r.id),
        kind: 'system' as const,
        title: String(r.name),
        subtitle: 'Design system',
        imageUrl: null,
        colors: extractHexes(ordered.length ? ordered : light),
      };
    }),
  ];
}

/** Colors for the chosen ids, re-read from the database so the client cannot inject colors. */
export async function colorsForPicks(
  sql: Sql,
  ids: string[],
): Promise<{ ids: string[]; colors: string[] }> {
  const wanted = ids.filter((id) => UUID.test(id));
  if (wanted.length === 0) return { ids: [], colors: [] };
  return colorsFromOptions(wanted, await pickOptions(sql, wanted));
}

/** The signed-in owner's brand and its rebuilt parts, or null (signed out, not theirs, unknown). */
export async function loadOwnBrand(
  id: string,
): Promise<{ row: BrandRow; brand: Brand | null } | null> {
  const user = await currentUser();
  if (!user || !UUID.test(id)) return null;
  const row = await asViewer(user, (sql) => brandById(sql, id, user.id));
  if (!row) return null;
  return { row, brand: row.generatedAt ? buildBrand(row) : null };
}
