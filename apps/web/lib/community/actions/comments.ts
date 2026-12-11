'use server';

import { revalidatePath } from 'next/cache';
import {
  cleanCommentBody,
  isSocialItemType,
  isUuid,
  reportReasonText,
} from '@1press/community/social';
import { asViewer } from '../db';
import { currentUser, isCurator } from '../session';
import type { ActionResult } from './social';

export type CommentResult = ActionResult & { id?: string };

function friendly(e: unknown, fallback: string): string {
  const m = e instanceof Error ? e.message : '';
  if (/rate limited/.test(m)) return 'You are commenting a lot. Take a break and try again later.';
  if (/same item/.test(m)) return 'That reply belongs to another thread.';
  if (/only curators/.test(m)) return 'Only curators can do that.';
  if (/only the author/.test(m)) return 'You can only edit your own comments.';
  return fallback;
}

function safePath(p: unknown): string | null {
  return typeof p === 'string' && p.startsWith('/') && !p.startsWith('//') ? p : null;
}

/** Post a comment or a reply (P9-03). Rate limited in SQL (guard_comment, 10 an hour). */
export async function postComment(input: {
  itemType: string;
  itemId: string;
  body: string;
  parentId?: string | null;
  path?: string;
}): Promise<CommentResult> {
  const user = await currentUser();
  if (!user) return { ok: false, error: 'Sign in to comment.', signIn: true };
  if (!isSocialItemType(input.itemType) || !isUuid(input.itemId))
    return { ok: false, error: 'Unknown item.' };
  if (input.parentId && !isUuid(input.parentId)) return { ok: false, error: 'Unknown comment.' };
  const body = cleanCommentBody(input.body);
  if (!body.ok) return { ok: false, error: body.error };
  try {
    const [row] = await asViewer(
      user,
      (sql) =>
        sql<{ id: string }[]>`
        insert into comments (user_id, item_type, item_id, parent_id, body)
        values (${user.id}, ${input.itemType}, ${input.itemId}, ${input.parentId ?? null}, ${body.body})
        returning id`,
    );
    const path = safePath(input.path);
    if (path) revalidatePath(path);
    return { ok: true, id: row?.id };
  } catch (e) {
    return { ok: false, error: friendly(e, 'Could not post your comment. Try again.') };
  }
}

export async function editComment(id: string, body: string, path?: string): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) return { ok: false, error: 'Sign in first.', signIn: true };
  if (!isUuid(id)) return { ok: false, error: 'Unknown comment.' };
  const clean = cleanCommentBody(body);
  if (!clean.ok) return { ok: false, error: clean.error };
  try {
    const rows = await asViewer(
      user,
      (sql) => sql`update comments set body = ${clean.body}
        where id = ${id} and user_id = ${user.id} and status = 'visible' returning id`,
    );
    if (!rows.length) return { ok: false, error: 'You can only edit your own comments.' };
  } catch (e) {
    return { ok: false, error: friendly(e, 'Could not save. Try again.') };
  }
  const p = safePath(path);
  if (p) revalidatePath(p);
  return { ok: true };
}

/** Authors remove their own comment (status 'removed', replies stay readable). */
export async function removeComment(id: string, path?: string): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) return { ok: false, error: 'Sign in first.', signIn: true };
  if (!isUuid(id)) return { ok: false, error: 'Unknown comment.' };
  try {
    const rows = await asViewer(
      user,
      (sql) =>
        sql`update comments set status = 'removed' where id = ${id} and user_id = ${user.id} returning id`,
    );
    if (!rows.length) return { ok: false, error: 'You can only delete your own comments.' };
  } catch (e) {
    return { ok: false, error: friendly(e, 'Could not delete. Try again.') };
  }
  const p = safePath(path);
  if (p) revalidatePath(p);
  return { ok: true };
}

/** Report an item or a comment with a reason (P9-03). Members only; 10 an hour (guard_report). */
export async function reportItem(input: {
  itemType: string;
  itemId: string;
  reason: string;
  note?: string;
}): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) return { ok: false, error: 'Sign in to report.', signIn: true };
  if (
    !(isSocialItemType(input.itemType) || input.itemType === 'comment') ||
    !isUuid(input.itemId)
  ) {
    return { ok: false, error: 'Unknown item.' };
  }
  const reason = reportReasonText(input.reason, input.note);
  if (!reason.ok) return { ok: false, error: reason.error };
  try {
    await asViewer(
      user,
      (sql) => sql`insert into reports (user_id, item_type, item_id, reason)
        values (${user.id}, ${input.itemType}, ${input.itemId}, ${reason.text})`,
    );
  } catch (e) {
    const m = e instanceof Error ? e.message : '';
    return {
      ok: false,
      error: /rate limited/.test(m)
        ? 'You have sent a lot of reports. Try again later.'
        : 'Could not send the report. Try again.',
    };
  }
  return { ok: true };
}

// Moderation (curators) ----------------------------------------------------------------------

export async function moderateComment(
  id: string,
  status: 'visible' | 'hidden',
): Promise<ActionResult> {
  const user = await currentUser();
  if (!isCurator(user)) return { ok: false, error: 'Only curators moderate comments.' };
  if (!isUuid(id) || (status !== 'visible' && status !== 'hidden'))
    return { ok: false, error: 'Unknown comment.' };
  try {
    const rows = await asViewer(
      user,
      (sql) => sql`update comments set status = ${status} where id = ${id} returning id`,
    );
    if (!rows.length) return { ok: false, error: 'Comment not found.' };
  } catch (e) {
    return { ok: false, error: friendly(e, 'Could not update. Try again.') };
  }
  revalidatePath('/community/moderation');
  return { ok: true };
}

/**
 * Close a report. 'resolved' means action was taken; when the report is about a comment the
 * curator can hide it in the same step. 'dismissed' means no action.
 */
export async function closeReport(
  id: string,
  outcome: 'resolved' | 'dismissed',
  opts: { resolution?: string; hideComment?: boolean } = {},
): Promise<ActionResult> {
  const user = await currentUser();
  if (!isCurator(user)) return { ok: false, error: 'Only curators review reports.' };
  if (!isUuid(id) || (outcome !== 'resolved' && outcome !== 'dismissed'))
    return { ok: false, error: 'Unknown report.' };
  const resolution = (opts.resolution ?? '').trim().slice(0, 500) || null;
  try {
    // asViewer runs in one transaction: a throw rolls both statements back.
    await asViewer(user!, async (sql) => {
      const [r] = await sql<{ item_type: string; item_id: string }[]>`
        update reports set status = ${outcome}, resolution = ${resolution}, reviewer_id = ${user!.id}
        where id = ${id} and status = 'open' returning item_type, item_id`;
      if (!r) throw new Error('report not open');
      if (opts.hideComment && outcome === 'resolved' && r.item_type === 'comment') {
        await sql`update comments set status = 'hidden' where id = ${r.item_id}`;
      }
    });
  } catch (e) {
    const m = e instanceof Error ? e.message : '';
    return {
      ok: false,
      error: /not open/.test(m)
        ? 'This report was already closed.'
        : 'Could not update. Try again.',
    };
  }
  revalidatePath('/community/moderation');
  return { ok: true };
}
