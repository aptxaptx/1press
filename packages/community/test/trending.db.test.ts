import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { trendingScore, type TrendingEvent } from '../src/trending';
import { freshDb, type TestDb } from './db';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const C = '00000000-0000-4000-8000-00000000000c';
const D = '00000000-0000-4000-8000-00000000000d';

/** [item, kind, hours ago, vote value] */
const FIXTURE: [string, TrendingEvent['kind'], number, number][] = [
  [A, 'pull', 1, 1],
  [A, 'pull', 2, 1],
  [A, 'save', 3, 1],
  [B, 'pull', 100, 1],
  [B, 'pull', 100, 1],
  [B, 'pull', 100, 1],
  [B, 'pull', 100, 1],
  [B, 'vote', 120, 1],
  [B, 'pull', 200, 1],
  [C, 'vote', 5, 1],
  [C, 'vote', 6, -1],
  [C, 'save', 30, 1],
  [D, 'save', 160, 1],
  [D, 'vote', 10, 1],
];

describe('trending_items view', () => {
  let t: TestDb;
  beforeAll(async () => {
    t = await freshDb();
    let n = 0;
    for (const [item, kind, h, value] of FIXTURE) {
      const u = await t.user(`u${n++}`);
      if (kind === 'pull')
        await t.sql`insert into pulls (item_type, item_id, source, created_at) values ('pattern', ${item}, 'copy', now() - make_interval(hours => ${h}))`;
      if (kind === 'save')
        await t.sql`insert into saves (user_id, item_type, item_id, created_at) values (${u}, 'pattern', ${item}, now() - make_interval(hours => ${h}))`;
      if (kind === 'vote')
        await t.sql`insert into votes (user_id, item_type, item_id, value, created_at) values (${u}, 'pattern', ${item}, ${value}, now() - make_interval(hours => ${h}))`;
    }
  });
  afterAll(async () => t.drop());

  it('orders and scores items like trendingScore()', async () => {
    const rows = await t.asAnon(
      (tx) =>
        tx<
          { item_id: string; score: number; pulls_7d: string; saves_7d: string; votes_7d: string }[]
        >`
        select item_id, score, pulls_7d, saves_7d, votes_7d from trending_items order by score desc`,
    );
    const now = new Date();
    const expected = [A, B, C, D]
      .map((id) => ({
        id,
        score: trendingScore(
          FIXTURE.filter((f) => f[0] === id).map(([, kind, h, value]) => ({
            kind,
            value,
            at: new Date(now.getTime() - h * 3_600_000),
          })),
          now,
        ),
      }))
      .sort((a, b) => b.score - a.score);
    expect(rows.map((r) => r.item_id)).toEqual(expected.map((e) => e.id));
    rows.forEach((r, i) => expect(r.score).toBeCloseTo(expected[i]!.score, 3));
    const b = rows.find((r) => r.item_id === B)!;
    expect(Number(b.pulls_7d)).toBe(4);
    expect(Number(b.votes_7d)).toBe(1);
  });
});
