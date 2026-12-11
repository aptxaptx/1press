'use server';

import { as, userClaims } from '@1press/db';
import { emptyProgress, mergeProgress, type LocalProgress } from '@1press/tools/learn/client';
import { currentUserId } from '../../tools/_lib/session';

export type SyncResult =
  { ok: true; progress: LocalProgress } | { ok: false; reason: 'signed-out' | 'invalid' | 'error' };

/**
 * Merge signed-out local Learn progress into the member's account (CLAUDE.md section 17).
 *
 * Storage choice: one row in public.tool_saves with tool = 'learn-progress' holding the merged
 * LocalProgress JSON. tool_saves.tool has no check constraint (0001_core.sql) and RLS already
 * limits rows to their owner. public.lesson_progress was not used because it references
 * lessons.id, and the lessons table is empty while lessons live as markdown files; when lessons
 * are seeded into the table, completions can be mirrored there from this JSON.
 */
const TOOL = 'learn-progress';
const MAX_BYTES = 200_000;

function isProgress(v: unknown): v is LocalProgress {
  if (!v || typeof v !== 'object') return false;
  const p = v as Record<string, unknown>;
  const streak = p.streak as Record<string, unknown> | undefined;
  return (
    typeof p.completed === 'object' &&
    p.completed !== null &&
    typeof p.drills === 'object' &&
    p.drills !== null &&
    !!streak &&
    typeof streak.current === 'number' &&
    typeof streak.longest === 'number' &&
    (streak.lastDay === null || typeof streak.lastDay === 'string')
  );
}

export async function syncProgress(local: LocalProgress): Promise<SyncResult> {
  if (!isProgress(local) || JSON.stringify(local).length > MAX_BYTES)
    return { ok: false, reason: 'invalid' };
  const userId = await currentUserId();
  if (!userId) return { ok: false, reason: 'signed-out' };
  try {
    const progress = await as(userClaims(userId), async (sql) => {
      const rows =
        await sql`select id, data from public.tool_saves where user_id = ${userId} and tool = ${TOOL} order by created_at limit 1`;
      const row = rows[0];
      const remote = row && isProgress(row.data) ? (row.data as LocalProgress) : emptyProgress();
      const merged = mergeProgress(local, remote);
      const json = sql.json(JSON.parse(JSON.stringify(merged)));
      if (row) {
        await sql`update public.tool_saves set data = ${json}, updated_at = now() where id = ${row.id as string}`;
      } else {
        await sql`insert into public.tool_saves (user_id, tool, name, data) values (${userId}, ${TOOL}, 'Learn progress', ${json})`;
      }
      return merged;
    });
    return { ok: true, progress };
  } catch {
    return { ok: false, reason: 'error' };
  }
}
