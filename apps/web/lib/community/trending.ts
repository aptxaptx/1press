import { asAnon, num } from './db';
import { resolveItems, type ItemCard } from './items';

export interface TrendingItem {
  itemType: string;
  itemId: string;
  score: number;
  pulls7d: number;
  saves7d: number;
  votes7d: number;
}

/**
 * Top items from the trending_items view (P9-02, D-community-03: pull 1, save 2, vote 1.5,
 * 48-hour half-life, 7-day window). For main's home "Trending" row and the library "Trending" sort:
 *   const top = await trendingItems(24, { itemType: 'pattern' });
 * Read as an anonymous visitor so it caches and never leaks drafts.
 */
export async function trendingItems(
  limit = 24,
  opts: { itemType?: 'screen' | 'pattern' | 'system' | 'flow' } = {},
): Promise<TrendingItem[]> {
  const n = Math.max(1, Math.min(limit, 200));
  const rows = await asAnon(
    (sql) => sql<Record<string, unknown>[]>`
      select item_type, item_id, score, pulls_7d, saves_7d, votes_7d from trending_items
      where score > 0 ${opts.itemType ? sql`and item_type = ${opts.itemType}` : sql``}
      order by score desc, item_id limit ${n}`,
  );
  return rows.map((r) => ({
    itemType: String(r.item_type),
    itemId: String(r.item_id),
    score: Number(r.score),
    pulls7d: num(r.pulls_7d),
    saves7d: num(r.saves_7d),
    votes7d: num(r.votes_7d),
  }));
}

/** Trending items with titles, links and thumbnails; items the public cannot see are dropped. */
export async function trendingCards(
  limit = 12,
  opts: { itemType?: 'screen' | 'pattern' | 'system' | 'flow' } = {},
): Promise<(TrendingItem & { card: ItemCard })[]> {
  const top = await trendingItems(limit * 2, opts);
  const cards = await asAnon((sql) =>
    resolveItems(
      sql,
      top.map((t) => ({ type: t.itemType, id: t.itemId })),
    ),
  );
  return top
    .flatMap((t) => {
      const card = cards.get(`${t.itemType}:${t.itemId}`);
      return card ? [{ ...t, card }] : [];
    })
    .slice(0, limit);
}
