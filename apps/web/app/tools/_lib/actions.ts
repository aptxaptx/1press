'use server';

import { as, userClaims } from '@1press/db';
import type { ToolId } from '@1press/tools/types';
import { TOOLS } from './registry';
import { currentUserId } from './session';

export type SaveResult =
  { ok: true; id: string } | { ok: false; reason: 'signed-out' | 'invalid' | 'error' };

const MAX_BYTES = 200_000;

/** Save a tool output to the member's workspace (tool_saves, RLS: own rows only). */
export async function saveToolOutput(
  tool: ToolId,
  name: string,
  data: unknown,
): Promise<SaveResult> {
  if (!TOOLS.some((t) => t.id === tool)) return { ok: false, reason: 'invalid' };
  const cleanName =
    String(name ?? '')
      .trim()
      .slice(0, 80) || 'Untitled';
  const json = JSON.stringify(data ?? null);
  if (json.length > MAX_BYTES) return { ok: false, reason: 'invalid' };
  const userId = await currentUserId();
  if (!userId) return { ok: false, reason: 'signed-out' };
  try {
    const rows = await as(
      userClaims(userId),
      (sql) =>
        sql`insert into public.tool_saves (user_id, tool, name, data) values (${userId}, ${tool}, ${cleanName}, ${sql.json(JSON.parse(json))}) returning id`,
    );
    const id = rows[0]?.id;
    return typeof id === 'string' ? { ok: true, id } : { ok: false, reason: 'error' };
  } catch {
    return { ok: false, reason: 'error' };
  }
}
