/**
 * Press rows: create, read with visibility, daily counts and the URL-and-taste cache.
 * Runs as the owner role (server only) and enforces visibility itself: a private press is visible
 * only to its owner.
 */
import { db } from '@1press/db';
import type { Mark } from '@1press/taste/sample';
import type { PressInputKind, PressStatus, TasteTokens } from '@1press/taste/press/index';
import { PRESS_CACHE_HOURS, startOfUtcDay } from '@1press/taste/press/limits';
import type { Viewer } from './viewer';
import type { Visitor } from './visitor';
import { isUuid } from './validate';

export interface ProgressStep {
  status: PressStatus;
  at: string;
}

export interface PressRow {
  id: string;
  user_id: string | null;
  input_url: string | null;
  upload_url: string | null;
  input_kind: PressInputKind;
  input_hash: string;
  taste_id: string;
  status: PressStatus;
  error: string | null;
  score: number | null;
  marks: Mark[];
  tokens: TasteTokens | Record<string, never>;
  before_url: string | null;
  before_mobile_url: string | null;
  after_url: string | null;
  prompt: string | null;
  public: boolean;
  mode: 'ai' | 'rules' | 'cache';
  cached_from: string | null;
  progress: ProgressStep[];
  duration_ms: number | null;
  created_at: Date;
  finished_at: Date | null;
}

const COLUMNS = `id, user_id, input_url, upload_url, input_kind, input_hash, taste_id, status, error,
  score, marks, tokens, before_url, before_mobile_url, after_url, prompt, public, mode, cached_from,
  progress, duration_ms, created_at, finished_at`;

export function canSee(row: Pick<PressRow, 'public' | 'user_id'>, viewer: Viewer): boolean {
  return row.public || (!!viewer.userId && row.user_id === viewer.userId);
}

/** A press the viewer may see, or null (missing or private to someone else). */
export async function getPress(id: string, viewer: Viewer): Promise<PressRow | null> {
  if (!isUuid(id)) return null;
  const [row] = (await db().unsafe(`select ${COLUMNS} from public.presses where id = $1`, [
    id,
  ])) as unknown as PressRow[];
  if (!row || !canSee(row, viewer)) return null;
  return row;
}

/** Lightweight status read for the progress stream. */
export async function getPressStatus(
  id: string,
  viewer: Viewer,
): Promise<Pick<PressRow, 'status' | 'error' | 'progress'> | null> {
  if (!isUuid(id)) return null;
  const [row] = (await db()`
    select status, error, progress, public, user_id from public.presses where id = ${id}
  `) as unknown as (PressRow & { public: boolean })[];
  if (!row || !canSee(row, viewer)) return null;
  return { status: row.status, error: row.error, progress: row.progress };
}

/**
 * Presses started today (UTC) by this member, or by this visitor's cookie or IP. Cache hits do
 * not count (D-press-03).
 */
export async function countPressesToday(
  viewer: Viewer,
  visitor: Visitor,
  now = new Date(),
): Promise<number> {
  const since = startOfUtcDay(now);
  const sql = db();
  const who = viewer.userId
    ? sql`user_id = ${viewer.userId}`
    : visitor.cookieHash
      ? sql`(visitor_hash = ${visitor.cookieHash} or ip_hash = ${visitor.ipHash})`
      : sql`ip_hash = ${visitor.ipHash}`;
  const [row] = await sql`
    select count(*)::int as n from public.presses
    where created_at >= ${since} and mode <> 'cache' and ${who}
  `;
  return Number(row?.n ?? 0);
}

interface NewPress {
  viewer: Viewer;
  visitor: Visitor;
  inputKind: PressInputKind;
  inputUrl: string | null;
  uploadUrl: string | null;
  inputHash: string;
  tasteId: string;
  public: boolean;
}

/**
 * Reuse a finished press of the same input and taste from the last PRESS_CACHE_HOURS: copy it
 * into a new row (mode 'cache') so the new visitor gets their own result and share link.
 * Authorization: source must be public, or owned by the caller. Private presses belonging to
 * another member are never selected, even when input_hash and taste_id match.
 */
export async function copyFromCache(p: NewPress): Promise<string | null> {
  const sql = db();
  const since = new Date(Date.now() - PRESS_CACHE_HOURS * 3600 * 1000);
  // Resolve an authorized source first so the ownership check is not buried in an INSERT…SELECT.
  const [src] =
    p.viewer.userId != null
      ? await sql<{ id: string }[]>`
          select src.id
          from public.presses src
          where src.input_hash = ${p.inputHash}
            and src.taste_id = ${p.tasteId}
            and src.status = 'done'
            and src.created_at >= ${since}
            and (src.public = true or src.user_id = ${p.viewer.userId})
          order by src.created_at desc
          limit 1`
      : await sql<{ id: string }[]>`
          select src.id
          from public.presses src
          where src.input_hash = ${p.inputHash}
            and src.taste_id = ${p.tasteId}
            and src.status = 'done'
            and src.created_at >= ${since}
            and src.public = true
          order by src.created_at desc
          limit 1`;
  if (!src?.id) return null;

  const [row] = await sql`
    insert into public.presses (
      user_id, visitor_hash, ip_hash, input_url, upload_url, input_kind, input_hash, taste_id,
      status, score, marks, tokens, before_url, before_mobile_url, after_url, after_html, prompt,
      outline, cards, public, mode, cached_from, progress, duration_ms, started_at, finished_at
    )
    select ${p.viewer.userId}::uuid, ${p.visitor.cookieHash}::text, ${p.visitor.ipHash}::text,
      ${p.inputUrl}::text,
      src.upload_url, src.input_kind, src.input_hash, src.taste_id,
      'done', src.score, src.marks, src.tokens, src.before_url, src.before_mobile_url, src.after_url,
      src.after_html, src.prompt, src.outline, src.cards, ${p.public}::boolean, 'cache', src.id,
      jsonb_build_array(jsonb_build_object('status', 'done', 'at', now())), 0, now(), now()
    from public.presses src
    where src.id = ${src.id}
      and src.status = 'done'
      and (
        src.public = true
        or (${p.viewer.userId}::uuid is not null and src.user_id = ${p.viewer.userId}::uuid)
      )
    returning id
  `;
  return (row?.id as string | undefined) ?? null;
}

export async function createPress(p: NewPress): Promise<string> {
  const [row] = await db()`
    insert into public.presses (
      user_id, visitor_hash, ip_hash, input_url, upload_url, input_kind, input_hash, taste_id,
      status, public, progress
    ) values (
      ${p.viewer.userId}, ${p.visitor.cookieHash}, ${p.visitor.ipHash}, ${p.inputUrl},
      ${p.uploadUrl}, ${p.inputKind}, ${p.inputHash}, ${p.tasteId}, 'queued', ${p.public},
      jsonb_build_array(jsonb_build_object('status', 'queued', 'at', now()))
    )
    returning id
  `;
  return row!.id as string;
}

export interface RecentPress {
  id: string;
  input_url: string | null;
  taste_id: string;
  score: number | null;
}

/** The latest public, finished presses, for "Recent presses" on /press. */
export async function recentPublicPresses(limit = 12): Promise<RecentPress[]> {
  return (await db()`
    select id, input_url, taste_id, score from public.presses
    where public and status = 'done'
    order by coalesce(finished_at, created_at) desc limit ${limit}
  `) as unknown as RecentPress[];
}
