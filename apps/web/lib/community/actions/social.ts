'use server';

import { revalidatePath } from 'next/cache';
import { asViewer } from '../db';
import { currentUser } from '../session';

export type ActionResult = { ok: true } | { ok: false; error: string; signIn?: boolean };

const ITEM_TYPES = new Set(['screen', 'pattern', 'system', 'flow', 'collection']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function bad(error: string): ActionResult {
  return { ok: false, error };
}

export async function setFollow(
  creatorId: string,
  follow: boolean,
  handle?: string,
): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) return { ok: false, error: 'Sign in to follow creators.', signIn: true };
  if (!UUID.test(creatorId)) return bad('Unknown creator.');
  if (creatorId === user.id) return bad('You cannot follow yourself.');
  try {
    await asViewer(user, (sql) =>
      follow
        ? sql`insert into follows (user_id, creator_id) values (${user.id}, ${creatorId}) on conflict do nothing`
        : sql`delete from follows where user_id = ${user.id} and creator_id = ${creatorId}`,
    );
  } catch {
    return bad('Could not update. Try again.');
  }
  if (handle) revalidatePath(`/u/${handle}`);
  return { ok: true };
}

export async function setSave(
  itemType: string,
  itemId: string,
  saved: boolean,
): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) return { ok: false, error: 'Sign in to save.', signIn: true };
  if (!ITEM_TYPES.has(itemType) || !UUID.test(itemId)) return bad('Unknown item.');
  try {
    await asViewer(user, (sql) =>
      saved
        ? sql`insert into saves (user_id, item_type, item_id) values (${user.id}, ${itemType}, ${itemId}) on conflict do nothing`
        : sql`delete from saves where user_id = ${user.id} and item_type = ${itemType} and item_id = ${itemId}`,
    );
  } catch {
    return bad('Could not save. Try again.');
  }
  return { ok: true };
}

export async function setVote(
  itemType: string,
  itemId: string,
  voted: boolean,
): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) return { ok: false, error: 'Sign in to vote.', signIn: true };
  if (!ITEM_TYPES.has(itemType) || !UUID.test(itemId)) return bad('Unknown item.');
  try {
    await asViewer(user, (sql) =>
      voted
        ? sql`insert into votes (user_id, item_type, item_id, value) values (${user.id}, ${itemType}, ${itemId}, 1)
              on conflict (user_id, item_type, item_id) do update set value = 1`
        : sql`delete from votes where user_id = ${user.id} and item_type = ${itemType} and item_id = ${itemId}`,
    );
  } catch {
    return bad('Could not vote. Try again.');
  }
  return { ok: true };
}
