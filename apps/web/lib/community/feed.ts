import type { Sql } from '@1press/db';
import { decodeCursor, encodeCursor } from '@1press/community/social';
import { resolveItems, type ItemCard } from './items';

export const FEED_PAGE = 12;

export interface FeedEntry {
  type: 'pattern' | 'system';
  id: string;
  at: string;
  creator: { handle: string | null; name: string; avatarUrl: string | null };
  card: ItemCard;
}

/**
 * Newest published patterns and public systems from creators the member follows (P9-04).
 * Keyset pagination on (created_at, id) so new items never shift a page.
 */
export async function followedFeed(
  sql: Sql,
  userId: string,
  cursor?: string | null,
  limit = FEED_PAGE,
): Promise<{ entries: FeedEntry[]; next: string | null; following: number }> {
  const after = decodeCursor(cursor);
  const [{ n } = { n: 0 }] = await sql<{ n: number }[]>`
    select count(*)::int as n from follows where user_id = ${userId}`;
  if (!n) return { entries: [], next: null, following: 0 };
  const rows = await sql<Record<string, unknown>[]>`
    with feed as (
      select 'pattern' as type, p.id, p.created_at, p.creator_id as who from patterns p
      where p.status = 'published' and p.creator_id in (select creator_id from follows where user_id = ${userId})
      union all
      select 'system', s.id, s.created_at, coalesce(s.creator_id, s.owner_id) from systems s
      where s.status = 'published' and s.visibility = 'public'
        and coalesce(s.creator_id, s.owner_id) in (select creator_id from follows where user_id = ${userId})
    )
    select f.type, f.id, f.created_at,
      to_char(f.created_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as cursor_at,
      pr.handle, coalesce(pr.name, pr.handle, 'Creator') as name, pr.avatar_url
    from feed f join profiles pr on pr.id = f.who
    ${after ? sql`where (f.created_at, f.id) < (${after.at}::timestamptz, ${after.id}::uuid)` : sql``}
    order by f.created_at desc, f.id desc
    limit ${limit + 1}`;
  const page = rows.slice(0, limit);
  const cards = await resolveItems(
    sql,
    page.map((r) => ({ type: String(r.type), id: String(r.id) })),
  );
  const entries = page.flatMap((r): FeedEntry[] => {
    const card = cards.get(`${String(r.type)}:${String(r.id)}`);
    if (!card) return [];
    return [
      {
        type: r.type as 'pattern' | 'system',
        id: String(r.id),
        at: new Date(r.created_at as string).toISOString(),
        creator: {
          handle: (r.handle as string | null) ?? null,
          name: String(r.name),
          avatarUrl: (r.avatar_url as string | null) ?? null,
        },
        card,
      },
    ];
  });
  const last = page[page.length - 1];
  const next =
    rows.length > limit && last ? encodeCursor(String(last.cursor_at), String(last.id)) : null;
  return { entries, next, following: n };
}
