import type { Sql } from '@1press/db';
import { issueNumberFromParam } from '@1press/community/weekly';
import { num } from './db';

export interface WeeklyIssue {
  id: string;
  number: number;
  slug: string;
  title: string;
  summary: string | null;
  body: string;
  heroImageUrl: string | null;
  appId: string | null;
  appName: string | null;
  appSlug: string | null;
  authorHandle: string | null;
  authorName: string | null;
  publishedAt: string | null;
  sentAt: string | null;
  recipients: number | null;
}

const select = (sql: Sql) => sql`
  select w.id, w.number, w.slug, w.title, w.summary, w.body, w.hero_image_url, w.app_id,
    a.name as app_name, a.slug as app_slug, p.handle as author_handle, coalesce(p.name, p.handle) as author_name,
    w.published_at, w.sent_at, w.recipients
  from weekly_issues w left join apps a on a.id = w.app_id left join profiles p on p.id = w.author_id`;

function toIssue(r: Record<string, unknown>): WeeklyIssue {
  const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
  return {
    id: String(r.id),
    number: Number(r.number),
    slug: String(r.slug),
    title: String(r.title),
    summary: (r.summary as string | null) ?? null,
    body: String(r.body),
    heroImageUrl: (r.hero_image_url as string | null) ?? null,
    appId: (r.app_id as string | null) ?? null,
    appName: (r.app_name as string | null) ?? null,
    appSlug: (r.app_slug as string | null) ?? null,
    authorHandle: (r.author_handle as string | null) ?? null,
    authorName: (r.author_name as string | null) ?? null,
    publishedAt: iso(r.published_at),
    sentAt: iso(r.sent_at),
    recipients: r.recipients == null ? null : num(r.recipients),
  };
}

/** Issues the caller may read (weekly_read RLS: published ones, or all for curators). */
export async function listIssues(
  sql: Sql,
  opts: { publishedOnly?: boolean } = {},
): Promise<WeeklyIssue[]> {
  const rows = await sql<Record<string, unknown>[]>`
    ${select(sql)}
    ${opts.publishedOnly ? sql`where w.published_at is not null and w.published_at <= now()` : sql``}
    order by w.number desc limit 200`;
  return rows.map(toIssue);
}

/** `/weekly/1-linear`, `/weekly/1` or the exact slug. */
export async function issueByParam(sql: Sql, param: string): Promise<WeeklyIssue | null> {
  const n = issueNumberFromParam(param);
  const rows = await sql<Record<string, unknown>[]>`
    ${select(sql)} where w.slug = ${param} ${n !== null ? sql`or w.number = ${n}` : sql``}
    order by (w.slug = ${param}) desc limit 1`;
  return rows[0] ? toIssue(rows[0]) : null;
}

export async function issueById(sql: Sql, id: string): Promise<WeeklyIssue | null> {
  const rows = await sql<Record<string, unknown>[]>`${select(sql)} where w.id = ${id}`;
  return rows[0] ? toIssue(rows[0]) : null;
}

export interface EmbeddedScreen {
  id: string;
  imageUrl: string;
  width: number;
  height: number;
  /** Null when the app is not public (e.g. local fixtures). */
  appName: string | null;
  appSlug: string | null;
  altText: string | null;
}

/** Screens embedded with `![alt](screen:<uuid>)`, keyed by id. Unpublished screens drop out. */
export async function embeddedScreens(
  sql: Sql,
  ids: readonly string[],
): Promise<Map<string, EmbeddedScreen>> {
  const out = new Map<string, EmbeddedScreen>();
  if (!ids.length) return out;
  const rows = await sql<Record<string, unknown>[]>`
    select s.id, s.image_url, s.width, s.height, s.alt_text, a.name as app_name, a.slug as app_slug
    from screens s left join apps a on a.id = s.app_id where s.id = any(${[...ids]}::uuid[])`;
  for (const r of rows) {
    out.set(String(r.id), {
      id: String(r.id),
      imageUrl: String(r.image_url),
      width: Number(r.width) || 1440,
      height: Number(r.height) || 900,
      appName: (r.app_name as string | null) ?? null,
      appSlug: (r.app_slug as string | null) ?? null,
      altText: (r.alt_text as string | null) ?? null,
    });
  }
  return out;
}

export function issueDate(iso: string | null): string {
  if (!iso) return 'Draft';
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
