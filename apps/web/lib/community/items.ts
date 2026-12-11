import type { Sql } from '@1press/db';
import { itemHref, ITEM_LABELS } from '@1press/community/social';
import { num } from './db';

export interface ItemRef {
  type: string;
  id: string;
}

export interface ItemCard {
  type: string;
  id: string;
  title: string;
  href: string;
  label: string;
  imageUrl: string | null;
  credit: string | null;
}

export const itemKey = (r: ItemRef) => `${r.type}:${r.id}`;

/**
 * Titles, links and thumbnails for a mixed list of library items, in one query per type. Runs
 * with the caller's rights, so items the reader cannot see (drafts, private systems) drop out.
 */
export async function resolveItems(
  sql: Sql,
  refs: readonly ItemRef[],
): Promise<Map<string, ItemCard>> {
  const ids = (t: string) => [...new Set(refs.filter((r) => r.type === t).map((r) => r.id))];
  const out = new Map<string, ItemCard>();
  const put = (type: string, r: Record<string, unknown>) => {
    const id = String(r.id);
    out.set(`${type}:${id}`, {
      type,
      id,
      title: String(r.title ?? ITEM_LABELS[type] ?? 'Item'),
      href: itemHref(type, id, (r.slug as string | null) ?? null),
      label: ITEM_LABELS[type] ?? 'Item',
      imageUrl: (r.image_url as string | null) ?? null,
      credit: (r.credit as string | null) ?? null,
    });
  };
  const [screens, patterns, systems, flows] = [
    ids('screen'),
    ids('pattern'),
    ids('system'),
    ids('flow'),
  ];
  const jobs: Promise<void>[] = [];
  if (screens.length)
    jobs.push(
      sql<Record<string, unknown>[]>`
        select s.id, coalesce(s.title, a.name || ' ' || coalesce(replace(s.screen_type, '-', ' '), 'screen'), 'Screen') as title,
          coalesce(s.thumb_url, s.image_url) as image_url, a.credit_name as credit
        from screens s left join apps a on a.id = s.app_id where s.id = any(${screens}::uuid[])`.then(
        (rows) => rows.forEach((r) => put('screen', r)),
      ),
    );
  if (patterns.length)
    jobs.push(
      sql<Record<string, unknown>[]>`
        select p.id, p.slug, p.title, coalesce(s.thumb_url, s.image_url) as image_url,
          coalesce(pr.name, pr.handle, a.credit_name) as credit
        from patterns p join screens s on s.id = p.screen_id left join apps a on a.id = s.app_id
        left join profiles pr on pr.id = p.creator_id
        where p.id = any(${patterns}::uuid[])`.then((rows) =>
        rows.forEach((r) => put('pattern', r)),
      ),
    );
  if (systems.length)
    jobs.push(
      sql<Record<string, unknown>[]>`
        select s.id, s.slug, s.name as title, null as image_url, coalesce(pr.name, pr.handle) as credit
        from systems s left join profiles pr on pr.id = coalesce(s.creator_id, s.owner_id)
        where s.id = any(${systems}::uuid[])`.then((rows) => rows.forEach((r) => put('system', r))),
    );
  if (flows.length)
    jobs.push(
      sql<Record<string, unknown>[]>`
        select f.id, f.slug, f.name as title, coalesce(s.thumb_url, s.image_url) as image_url, a.credit_name as credit
        from flows f left join apps a on a.id = f.app_id
        left join screens s on s.id = f.screen_ids[1]
        where f.id = any(${flows}::uuid[])`.then((rows) => rows.forEach((r) => put('flow', r))),
    );
  await Promise.all(jobs);
  return out;
}

export interface SocialState {
  saves: number;
  votes: number;
  saved: boolean;
  voted: boolean;
}

/** Public counts (item_social) plus the viewer's own save and vote, for a list of items. */
export async function socialState(
  sql: Sql,
  refs: readonly ItemRef[],
  viewerId: string | null,
): Promise<Map<string, SocialState>> {
  const out = new Map<string, SocialState>();
  for (const r of refs) out.set(itemKey(r), { saves: 0, votes: 0, saved: false, voted: false });
  if (!refs.length) return out;
  const types = refs.map((r) => r.type);
  const ids = refs.map((r) => r.id);
  const rows = await sql<Record<string, unknown>[]>`
    with refs as (select * from unnest(${types}::text[], ${ids}::uuid[]) as r(item_type, item_id))
    select r.item_type, r.item_id, coalesce(s.saves, 0) as saves, coalesce(s.votes, 0) as votes,
      exists (select 1 from saves x where x.user_id = ${viewerId}::uuid and x.item_type = r.item_type and x.item_id = r.item_id) as saved,
      exists (select 1 from votes x where x.user_id = ${viewerId}::uuid and x.item_type = r.item_type and x.item_id = r.item_id and x.value > 0) as voted
    from refs r left join item_social s on s.item_type = r.item_type and s.item_id = r.item_id`;
  for (const r of rows) {
    out.set(`${String(r.item_type)}:${String(r.item_id)}`, {
      saves: num(r.saves),
      votes: num(r.votes),
      saved: Boolean(r.saved),
      voted: Boolean(r.voted),
    });
  }
  return out;
}
