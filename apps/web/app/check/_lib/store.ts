import { as, anonClaims, userClaims } from '@1press/db';
import type { TasteResult } from '@1press/taste';
import type { Roast } from '@1press/tools/check/roast';
import { cleanRoast, storedResult, UUID_RE } from './shape';

/**
 * public.checks access. Only the score, marks, roast and a SHA-256 of the input are stored; the
 * code itself never is (CLAUDE.md sections 13 and 32). RLS: anyone may insert a row with
 * user_id null or their own id; public rows are readable by everyone.
 */
export async function insertCheck(row: {
  userId: string | null;
  inputHash: string;
  result: TasteResult;
  roast: Roast;
}): Promise<string | null> {
  const claims = row.userId ? userClaims(row.userId) : anonClaims;
  const rows = await as(
    claims,
    (sql) =>
      sql`insert into public.checks (user_id, input_hash, score, marks, roast, public)
        values (${row.userId}, ${row.inputHash}, ${row.result.score}, ${sql.json(JSON.parse(JSON.stringify(row.result.marks)))}, ${JSON.stringify(row.roast)}, true)
        returning id`,
  );
  const id = rows[0]?.id;
  return typeof id === 'string' ? id : null;
}

export interface SharedCheck {
  id: string;
  result: TasteResult;
  roast: Roast | null;
  createdAt: string;
}

/** Read a shared (public) check as an anonymous visitor. Null when missing or private. */
export async function readSharedCheck(id: string): Promise<SharedCheck | null> {
  if (!UUID_RE.test(id)) return null;
  try {
    const rows = await as(
      anonClaims,
      (sql) =>
        sql`select id, score, marks, roast, created_at from public.checks where id = ${id} and public = true`,
    );
    const r = rows[0];
    if (!r) return null;
    const created =
      r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at ?? '');
    return {
      id: String(r.id),
      result: storedResult(r.score, r.marks),
      roast: cleanRoast(r.roast),
      createdAt: created,
    };
  } catch {
    return null;
  }
}
