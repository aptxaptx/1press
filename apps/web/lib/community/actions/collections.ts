'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { cleanCollection, isCollectableType, isUuid } from '@1press/community/social';
import { asViewer } from '../db';
import { collectionsForItem } from '../collections';
import { currentUser } from '../session';
import type { ActionResult } from './social';

export type FormState = { error?: string; ok?: boolean } | null;

function refresh(id?: string) {
  revalidatePath('/me/collections');
  revalidatePath('/collections');
  if (id) revalidatePath(`/collections/${id}`);
}

/** Create a collection from the /me/collections form, then open it. */
export async function createCollection(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await currentUser();
  if (!user) return { error: 'Sign in to make collections.' };
  const c = cleanCollection({
    title: fd.get('title'),
    description: fd.get('description'),
    visibility: fd.get('visibility'),
  });
  if (!c.ok) return { error: c.error };
  let id = '';
  try {
    const [row] = await asViewer(
      user,
      (sql) =>
        sql<{ id: string }[]>`insert into collections (owner_id, title, description, visibility)
        values (${user.id}, ${c.title}, ${c.description}, ${c.visibility}) returning id`,
    );
    id = row!.id;
  } catch {
    return { error: 'Could not create the collection. Try again.' };
  }
  refresh();
  redirect(`/collections/${id}`);
}

export async function updateCollection(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await currentUser();
  if (!user) return { error: 'Sign in first.' };
  const id = String(fd.get('id') ?? '');
  if (!isUuid(id)) return { error: 'Unknown collection.' };
  const c = cleanCollection({
    title: fd.get('title'),
    description: fd.get('description'),
    visibility: fd.get('visibility'),
  });
  if (!c.ok) return { error: c.error };
  const rows = await asViewer(
    user,
    (
      sql,
    ) => sql`update collections set title = ${c.title}, description = ${c.description}, visibility = ${c.visibility}
      where id = ${id} and owner_id = ${user.id} returning id`,
  ).catch(() => []);
  if (!rows.length) return { error: 'Could not save. Try again.' };
  refresh(id);
  return { ok: true };
}

export async function deleteCollection(id: string): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) return { ok: false, error: 'Sign in first.', signIn: true };
  if (!isUuid(id)) return { ok: false, error: 'Unknown collection.' };
  const rows = await asViewer(
    user,
    (sql) => sql`delete from collections where id = ${id} and owner_id = ${user.id} returning id`,
  ).catch(() => []);
  if (!rows.length) return { ok: false, error: 'Could not delete. Try again.' };
  refresh();
  return { ok: true };
}

/** Add or remove one item. New items go to the end. RLS limits writes to the owner. */
export async function setCollected(
  collectionId: string,
  itemType: string,
  itemId: string,
  collected: boolean,
): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) return { ok: false, error: 'Sign in to collect.', signIn: true };
  if (!isUuid(collectionId) || !isCollectableType(itemType) || !isUuid(itemId)) {
    return { ok: false, error: 'Unknown item.' };
  }
  try {
    const rows = await asViewer(user, async (sql) => {
      const own =
        await sql`select 1 from collections where id = ${collectionId} and owner_id = ${user.id}`;
      if (!own.length) return [];
      if (collected) {
        await sql`insert into collection_items (collection_id, item_type, item_id, position)
          values (${collectionId}, ${itemType}, ${itemId},
            (select coalesce(max(position) + 1, 0) from collection_items where collection_id = ${collectionId}))
          on conflict do nothing`;
      } else {
        await sql`delete from collection_items where collection_id = ${collectionId}
          and item_type = ${itemType} and item_id = ${itemId}`;
        // Keep positions dense after a removal.
        await sql`update collection_items i set position = n.rn - 1 from (
          select item_type, item_id, row_number() over (order by position, created_at) as rn
          from collection_items where collection_id = ${collectionId}) n
          where i.collection_id = ${collectionId} and i.item_type = n.item_type and i.item_id = n.item_id`;
      }
      await sql`update collections set updated_at = now() where id = ${collectionId}`;
      return [1];
    });
    if (!rows.length) return { ok: false, error: 'You can only change your own collections.' };
  } catch {
    return { ok: false, error: 'Could not update the collection. Try again.' };
  }
  refresh(collectionId);
  return { ok: true };
}

/** Move one item to a 0-based position (move_collection_item renumbers densely). */
export async function moveCollectionItem(
  collectionId: string,
  itemType: string,
  itemId: string,
  position: number,
): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) return { ok: false, error: 'Sign in first.', signIn: true };
  if (
    !isUuid(collectionId) ||
    !isCollectableType(itemType) ||
    !isUuid(itemId) ||
    !Number.isInteger(position)
  ) {
    return { ok: false, error: 'Unknown item.' };
  }
  try {
    const ok = await asViewer(user, async (sql) => {
      const own =
        await sql`select 1 from collections where id = ${collectionId} and owner_id = ${user.id}`;
      if (!own.length) return false;
      await sql`select move_collection_item(${collectionId}, ${itemType}, ${itemId}, ${position})`;
      await sql`update collections set updated_at = now() where id = ${collectionId}`;
      return true;
    });
    if (!ok) return { ok: false, error: 'You can only change your own collections.' };
  } catch {
    return { ok: false, error: 'Could not move the item. Try again.' };
  }
  revalidatePath(`/collections/${collectionId}`);
  return { ok: true };
}

/** For the add-to-collection menu, loaded when it opens. */
export async function myCollectionsFor(
  itemType: string,
  itemId: string,
): Promise<
  | { ok: true; collections: { id: string; title: string; has: boolean }[] }
  | { ok: false; error: string; signIn?: boolean }
> {
  const user = await currentUser();
  if (!user) return { ok: false, error: 'Sign in to collect.', signIn: true };
  if (!isCollectableType(itemType) || !isUuid(itemId)) return { ok: false, error: 'Unknown item.' };
  const collections = await asViewer(user, (sql) =>
    collectionsForItem(sql, user.id, itemType, itemId),
  );
  return { ok: true, collections };
}

/** Quick create from the add-to menu: a private collection holding this item. */
export async function createCollectionWith(
  title: string,
  itemType: string,
  itemId: string,
): Promise<ActionResult & { id?: string }> {
  const user = await currentUser();
  if (!user) return { ok: false, error: 'Sign in to collect.', signIn: true };
  const c = cleanCollection({ title, visibility: 'private' });
  if (!c.ok) return { ok: false, error: c.error };
  if (!isCollectableType(itemType) || !isUuid(itemId)) return { ok: false, error: 'Unknown item.' };
  try {
    const id = await asViewer(user, async (sql) => {
      const [row] = await sql<
        { id: string }[]
      >`insert into collections (owner_id, title, visibility)
        values (${user.id}, ${c.title}, 'private') returning id`;
      await sql`insert into collection_items (collection_id, item_type, item_id, position) values (${row!.id}, ${itemType}, ${itemId}, 0)`;
      return row!.id;
    });
    refresh();
    return { ok: true, id };
  } catch {
    return { ok: false, error: 'Could not create the collection. Try again.' };
  }
}
