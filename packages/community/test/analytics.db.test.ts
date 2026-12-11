import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { creatorAnalytics, type CreatorAnalytics, type PullEvent } from '../src/analytics';
import { freshDb, type TestDb } from './db';

describe('creator_analytics() matches the pulls table', () => {
  let t: TestDb;
  let maker = '';
  let rival = '';
  let p1 = '';
  let p2 = '';
  beforeAll(async () => {
    t = await freshDb();
    maker = await t.user('maker', 'creator');
    rival = await t.user('rival', 'creator');
    const [app] = await t.sql<{ id: string }[]>`
      insert into apps (slug, name, url, credit_name, credit_url)
      values ('a', 'A', 'https://a.dev', 'A', 'https://a.dev') returning id`;
    const [s] = await t.sql<{ id: string }[]>`
      insert into screens (app_id, image_url, width, height) values (${app!.id}, '/x.webp', 1, 1) returning id`;
    const pats = await t.sql<{ id: string }[]>`
      insert into patterns (slug, screen_id, creator_id, title, prompt, status) values
        ('p1', ${s!.id}, ${maker}, 'P1', 'x', 'published'),
        ('p2', ${s!.id}, ${maker}, 'P2', 'x', 'published') returning id`;
    p1 = pats[0]!.id;
    p2 = pats[1]!.id;
    const rows: [string, string, string | null, number][] = [
      [p1, 'copy', null, 0],
      [p1, 'mcp', 'claude', 0],
      [p1, 'mcp', 'claude', 1],
      [p2, 'export', 'cursor', 2],
      [p2, 'ai_app', 'chatgpt', 5],
      [p1, 'api', '', 12],
      [p2, 'copy', null, 40],
    ];
    for (const [item, source, client, daysAgo] of rows)
      await t.sql`insert into pulls (item_type, item_id, creator_id, source, client, created_at)
        values ('pattern', ${item}, ${maker}, ${source}, ${client}, now() - make_interval(days => ${daysAgo}))`;
    await t.sql`insert into pulls (item_type, item_id, creator_id, source) values ('pattern', ${p1}, ${rival}, 'copy')`;
  });
  afterAll(async () => t.drop());

  const analytics = (id: string, days: number) =>
    t.asUser(id, (tx) =>
      tx<{ a: CreatorAnalytics & { followers: number; saves: number } }[]>`
        select creator_analytics(${days}) as a`.then((r) => r[0]!.a),
    );

  it('totals equal count(*) from pulls in the window, and allTime equals all pulls', async () => {
    const a = await analytics(maker, 30);
    const [raw] = await t.sql<{ win: string; all: string }[]>`
      select count(*) filter (where created_at >= (((now() at time zone 'utc')::date - 29)::timestamp at time zone 'utc')) as win,
        count(*) as all from pulls where creator_id = ${maker}`;
    expect(a.totals.all).toBe(Number(raw!.win));
    expect(a.totals.all).toBe(6);
    expect(a.allTime).toBe(Number(raw!.all));
    expect(a.series).toHaveLength(30);
    expect(a.series.reduce((s, d) => s + d.total, 0)).toBe(a.totals.all);
    expect(a.totals).toMatchObject({ copy: 1, mcp: 2, api: 1, export: 1, ai_app: 1 });
    expect(a.clients[0]).toEqual({ client: 'claude', pulls: 2 });
    expect(a.topItems[0]).toEqual({ itemType: 'pattern', itemId: p1, pulls: 4 });
  });

  it('returns the same shape and numbers as the TypeScript aggregation', async () => {
    const a = await analytics(maker, 7);
    const rows = await t.sql<PullEvent[]>`
      select created_at, source, client, item_type, item_id from pulls where creator_id = ${maker}`;
    const { followers, saves, ...rest } = a;
    expect([followers, saves]).toEqual([0, 0]);
    expect(rest).toEqual(creatorAnalytics(rows, { days: 7, now: new Date() }));
  });

  it('only shows the caller their own pulls and refuses visitors', async () => {
    expect((await analytics(rival, 30)).totals.all).toBe(1);
    await expect(t.asAnon((tx) => tx`select creator_analytics(30)`)).rejects.toThrow();
  });
});
