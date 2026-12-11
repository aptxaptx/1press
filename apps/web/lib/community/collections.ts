import type { Sql } from '@1press/db';
import { num } from './db';
import { resolveItems, type ItemCard } from './items';

export interface CollectionSummary {
  id: string;
  title: string;
  description: string | null;
  visibility: 'public' | 'private';
  ownerId: string;
  ownerHandle: string | null;
  ownerName: string;
  items: number;
  covers: string[];
  updatedAt: string;
}

const summarySelect = (sql: Sql) => sql`
  select c.id, c.title, c.description, c.visibility, c.owner_id, c.updated_at,
    p.handle as owner_handle, coalesce(p.name, p.handle, 'Member') as owner_name,
    (select count(*) from collection_items i where i.collection_id = c.id) as items
  from collections c left join profiles p on p.id = c.owner_id`;

function toSummary(r: Record<string, unknown>): CollectionSummary {
  return {
    id: String(r.id),
    title: String(r.title),
    description: (r.description as string | null) ?? null,
    visibility: r.visibility === 'public' ? 'public' : 'private',
    ownerId: String(r.owner_id),
    ownerHandle: (r.owner_handle as string | null) ?? null,
    ownerName: String(r.owner_name),
    items: num(r.items),
    covers: [],
    updatedAt: new Date(r.updated_at as string).toISOString(),
  };
}

/** Up to three thumbnails per collection for cards. Runs with the caller's rights. */
async function addCovers(sql: Sql, list: CollectionSummary[]): Promise<CollectionSummary[]> {
  if (!list.length) return list;
  const rows = await sql<{ collection_id: string; item_type: string; item_id: string }[]>`
    select collection_id, item_type, item_id from (
      select i.*, row_number() over (partition by collection_id order by position, created_at) as n
      from collection_items i where collection_id = any(${list.map((c) => c.id)}::uuid[])
    ) x where n <= 3 order by collection_id, n`;
  const cards = await resolveItems(
    sql,
    rows.map((r) => ({ type: r.item_type, id: String(r.item_id) })),
  );
  for (const c of list) {
    c.covers = rows
      .filter((r) => String(r.collection_id) === c.id)
      .map((r) => cards.get(`${r.item_type}:${r.item_id}`)?.imageUrl)
      .filter((u): u is string => Boolean(u));
  }
  return list;
}

/** Public collections with at least one item, newest activity first. */
export async function publicCollections(sql: Sql, limit = 60): Promise<CollectionSummary[]> {
  const rows = await sql<Record<string, unknown>[]>`
    ${summarySelect(sql)}
    where c.visibility = 'public' and exists (select 1 from collection_items i where i.collection_id = c.id)
    order by c.updated_at desc limit ${limit}`;
  return addCovers(sql, rows.map(toSummary));
}

export async function myCollections(sql: Sql, ownerId: string): Promise<CollectionSummary[]> {
  const rows = await sql<Record<string, unknown>[]>`
    ${summarySelect(sql)} where c.owner_id = ${ownerId} order by c.updated_at desc limit 200`;
  return addCovers(sql, rows.map(toSummary));
}

export interface CollectionEntry {
  type: string;
  id: string;
  position: number;
  card: ItemCard | null;
}

/** One collection (if the caller may see it) and its items in order. */
export async function collectionById(
  sql: Sql,
  id: string,
): Promise<{ collection: CollectionSummary; entries: CollectionEntry[] } | null> {
  const rows = await sql<Record<string, unknown>[]>`${summarySelect(sql)} where c.id = ${id}`;
  if (!rows[0]) return null;
  const collection = toSummary(rows[0]);
  const items = await sql<{ item_type: string; item_id: string; position: number }[]>`
    select item_type, item_id, position from collection_items where collection_id = ${id}
    order by position, created_at`;
  const cards = await resolveItems(
    sql,
    items.map((i) => ({ type: i.item_type, id: String(i.item_id) })),
  );
  return {
    collection,
    entries: items.map((i) => ({
      type: i.item_type,
      id: String(i.item_id),
      position: i.position,
      card: cards.get(`${i.item_type}:${i.item_id}`) ?? null,
    })),
  };
}

/** The viewer's collections with whether each holds this item (for the add-to menu). */
export async function collectionsForItem(
  sql: Sql,
  ownerId: string,
  itemType: string,
  itemId: string,
): Promise<{ id: string; title: string; has: boolean }[]> {
  const rows = await sql<{ id: string; title: string; has: boolean }[]>`
    select c.id, c.title, exists (select 1 from collection_items i where i.collection_id = c.id
      and i.item_type = ${itemType} and i.item_id = ${itemId}) as has
    from collections c where c.owner_id = ${ownerId} order by c.updated_at desc limit 50`;
  return rows.map((r) => ({ id: String(r.id), title: r.title, has: Boolean(r.has) }));
}
