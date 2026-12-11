import type { Sql } from '@1press/db';
import {
  SITE_URL,
  profileHref,
  sampleSystem,
  type DesignSystem,
  type SystemComponent,
  type SystemCredit,
  type SystemTokens,
} from '@1press/community';
import { num } from './db';

/** Design system pages and editor data (P6-05, P6-06, P6-07). Every query runs under RLS. */

export type SystemSource = 'explorer' | 'creator' | 'brand' | 'fork' | 'tool';
export const LIST_SOURCES = [
  { id: 'explorer', label: 'From real apps' },
  { id: 'creator', label: 'By creators' },
  { id: 'fork', label: 'Forks' },
] as const;
export type ListSource = (typeof LIST_SOURCES)[number]['id'];

export function isListSource(v: unknown): v is ListSource {
  return LIST_SOURCES.some((s) => s.id === v);
}

export interface SystemRow {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  ownerId: string | null;
  source: SystemSource;
  visibility: 'public' | 'unlisted' | 'private';
  status: 'draft' | 'review' | 'published' | 'rejected';
  currentVersionId: string | null;
  draft: SystemDraft | null;
  creator: { id: string; handle: string | null; name: string } | null;
  app: { name: string; url: string; slug: string } | null;
  original: { id: string; slug: string; name: string; creatorName: string | null } | null;
  pulls: number;
  pulls7d: number;
  updatedAt: Date;
}

/** The editable part of a system: what a version stores. */
export interface SystemDraft {
  tokens: SystemTokens;
  components: SystemComponent[];
  rules: string[];
  prompt: string;
}

export interface VersionInfo {
  id: string;
  version: number;
  createdAt: Date;
}

export interface SystemCard {
  slug: string;
  name: string;
  description: string | null;
  source: SystemSource;
  version: number | null;
  swatches: string[];
  creditLabel: string;
  creditHref: string | null;
  pulls: number;
}

const ROW_SELECT = (sql: Sql) => sql`
  select s.id, s.slug, s.name, s.description, s.owner_id, s.source, s.visibility, s.status,
    s.current_version_id, s.draft, s.updated_at,
    s.creator_id, p.handle as creator_handle, coalesce(p.name, p.handle) as creator_name,
    a.name as app_name, a.url as app_url, a.slug as app_slug,
    o.id as orig_id, o.slug as orig_slug, o.name as orig_name, coalesce(op.name, op.handle) as orig_creator_name,
    coalesce(st.pulls, 0) as pulls, coalesce(st.pulls_7d, 0) as pulls_7d
  from systems s
  left join profiles p on p.id = s.creator_id
  left join apps a on a.id = s.app_id
  left join systems o on o.id = s.forked_from
  left join profiles op on op.id = o.creator_id
  left join item_stats st on st.item_type = 'system' and st.item_id = s.id`;

function toRow(r: Record<string, unknown>): SystemRow {
  return {
    id: String(r.id),
    slug: String(r.slug),
    name: String(r.name),
    description: (r.description as string | null) ?? null,
    ownerId: (r.owner_id as string | null) ?? null,
    source: r.source as SystemSource,
    visibility: r.visibility as SystemRow['visibility'],
    status: r.status as SystemRow['status'],
    currentVersionId: (r.current_version_id as string | null) ?? null,
    draft: (r.draft as SystemDraft | null) ?? null,
    creator: r.creator_id
      ? {
          id: String(r.creator_id),
          handle: (r.creator_handle as string | null) ?? null,
          name: String(r.creator_name ?? 'Unknown'),
        }
      : null,
    app: r.app_name
      ? { name: String(r.app_name), url: String(r.app_url), slug: String(r.app_slug) }
      : null,
    original: r.orig_id
      ? {
          id: String(r.orig_id),
          slug: String(r.orig_slug),
          name: String(r.orig_name),
          creatorName: (r.orig_creator_name as string | null) ?? null,
        }
      : null,
    pulls: num(r.pulls),
    pulls7d: num(r.pulls_7d),
    updatedAt: r.updated_at as Date,
  };
}

/** Credit as the exporters expect it, built from the row's joins. */
export function creditFor(row: SystemRow): SystemCredit {
  const credit: SystemCredit = {};
  if (row.creator)
    credit.creator = {
      name: row.creator.name,
      ...(row.creator.handle
        ? { handle: row.creator.handle, url: `${SITE_URL}${profileHref(row.creator.handle)}` }
        : {}),
    };
  if (row.original)
    credit.forkedFrom = {
      slug: row.original.slug,
      name: row.original.name,
      ...(row.original.creatorName ? { creatorName: row.original.creatorName } : {}),
    };
  if (row.app && row.source === 'explorer')
    credit.inspiredBy = { name: row.app.name, url: row.app.url };
  return credit;
}

/** Short credit for cards and headers. */
export function creditLabel(row: Pick<SystemRow, 'creator' | 'app' | 'source'>): {
  label: string;
  href: string | null;
} {
  if (row.source === 'explorer' && row.app)
    return { label: `In the spirit of ${row.app.name}`, href: `/a/${row.app.slug}` };
  if (row.creator?.handle)
    return { label: `By ${row.creator.name}`, href: profileHref(row.creator.handle) };
  if (row.creator) return { label: `By ${row.creator.name}`, href: null };
  return { label: 'From the 1press Explorer', href: null };
}

export function toDesignSystem(row: SystemRow, v: SystemDraft & { version: number }): DesignSystem {
  return {
    slug: row.slug,
    name: row.name,
    ...(row.description ? { description: row.description } : {}),
    version: v.version,
    tokens: v.tokens,
    components: v.components,
    rules: v.rules,
    prompt: v.prompt,
    credit: creditFor(row),
  };
}

// ---------------------------------------------------------------------------
// Reads

export async function listSystems(sql: Sql, source?: ListSource): Promise<SystemCard[]> {
  const rows = await sql<Record<string, unknown>[]>`
    ${ROW_SELECT(sql)}
    where s.visibility = 'public' and s.status = 'published' and s.current_version_id is not null
      ${source ? sql`and s.source = ${source}` : sql``}
    order by coalesce(st.pulls, 0) desc, s.updated_at desc
    limit 120`;
  if (rows.length === 0) return [];
  const versions = await sql<{ id: string; version: number; tokens: SystemTokens }[]>`
    select id, version, tokens from system_versions
    where id in ${sql(rows.map((r) => String(r.current_version_id)))}`;
  const byId = new Map(versions.map((v) => [v.id, v]));
  return rows.map((r) => {
    const row = toRow(r);
    const v = row.currentVersionId ? byId.get(row.currentVersionId) : undefined;
    const light = v?.tokens?.color?.light ?? {};
    const credit = creditLabel(row);
    return {
      slug: row.slug,
      name: row.name,
      description: row.description,
      source: row.source,
      version: v?.version ?? null,
      swatches: ['canvas', 'surface', 'ink', 'accent', 'accent-soft']
        .map((k) => light[k])
        .filter((c): c is string => typeof c === 'string'),
      creditLabel: credit.label,
      creditHref: credit.href,
      pulls: row.pulls,
    };
  });
}

export async function systemBySlug(sql: Sql, slug: string): Promise<SystemRow | null> {
  const rows = await sql<Record<string, unknown>[]>`${ROW_SELECT(sql)} where s.slug = ${slug}`;
  return rows[0] ? toRow(rows[0]) : null;
}

export async function systemById(sql: Sql, id: string): Promise<SystemRow | null> {
  if (!UUID.test(id)) return null;
  const rows = await sql<Record<string, unknown>[]>`${ROW_SELECT(sql)} where s.id = ${id}`;
  return rows[0] ? toRow(rows[0]) : null;
}

export async function currentVersion(
  sql: Sql,
  row: SystemRow,
): Promise<(SystemDraft & VersionInfo) | null> {
  if (!row.currentVersionId) return null;
  const [v] = await sql<Record<string, unknown>[]>`
    select id, version, tokens, components, rules, prompt, created_at
    from system_versions where id = ${row.currentVersionId}`;
  if (!v) return null;
  return {
    id: String(v.id),
    version: Number(v.version),
    createdAt: v.created_at as Date,
    tokens: v.tokens as SystemTokens,
    components: v.components as SystemComponent[],
    rules: v.rules as string[],
    prompt: String(v.prompt),
  };
}

export async function versionHistory(sql: Sql, systemId: string): Promise<VersionInfo[]> {
  const rows = await sql<{ id: string; version: number; created_at: Date }[]>`
    select id, version, created_at from system_versions where system_id = ${systemId}
    order by version desc limit 50`;
  return rows.map((r) => ({ id: r.id, version: r.version, createdAt: r.created_at }));
}

export interface ForkInfo {
  slug: string;
  name: string;
  ownerHandle: string | null;
  createdAt: Date;
}

export async function forksOf(sql: Sql, systemId: string): Promise<ForkInfo[]> {
  const rows = await sql<
    { slug: string; name: string; owner_handle: string | null; created_at: Date }[]
  >`
    select slug, name, owner_handle, created_at from system_forks
    where original_id = ${systemId} order by created_at desc limit 24`;
  return rows.map((r) => ({
    slug: r.slug,
    name: r.name,
    ownerHandle: r.owner_handle,
    createdAt: r.created_at,
  }));
}

/** Systems the signed-in user owns, newest first (for the studio list). */
export async function ownSystems(sql: Sql, userId: string): Promise<SystemRow[]> {
  const rows = await sql<Record<string, unknown>[]>`
    ${ROW_SELECT(sql)} where s.owner_id = ${userId} order by s.updated_at desc limit 100`;
  return rows.map(toRow);
}

// ---------------------------------------------------------------------------
// Editor helpers

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The draft to open in the editor: unpublished edits, else the current version, else the sample. */
export async function editorDraft(sql: Sql, row: SystemRow): Promise<SystemDraft> {
  if (row.draft) return row.draft;
  const v = await currentVersion(sql, row);
  if (v) return { tokens: v.tokens, components: v.components, rules: v.rules, prompt: v.prompt };
  return starterDraft();
}

export function starterDraft(): SystemDraft {
  const s = sampleSystem();
  return { tokens: s.tokens, components: s.components, rules: s.rules, prompt: s.prompt };
}

export function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60)
      .replace(/-+$/g, '') || 'system'
  );
}

/** A slug nobody uses yet: base, base-2, base-3... Checks with service rights is not needed: slugs
 * are unique across all rows, so a clash on insert is retried by the caller. */
export async function freeSlug(sql: Sql, base: string): Promise<string> {
  const taken = await sql<{ slug: string }[]>`
    select slug from systems where slug = ${base} or slug like ${base + '-%'}`;
  const set = new Set(taken.map((t) => t.slug));
  if (!set.has(base)) return base;
  for (let i = 2; i < 1000; i++) if (!set.has(`${base}-${i}`)) return `${base}-${i}`;
  return `${base}-${Date.now().toString(36)}`;
}
