import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { freshDb, type TestDb } from './db';

interface Note {
  kind: string;
  payload: Record<string, unknown>;
}

describe('notification triggers', () => {
  let t: TestDb;
  let maker = '';
  let fan = '';
  let curator = '';
  let admin = '';
  let pattern = '';
  let system = '';
  beforeAll(async () => {
    t = await freshDb();
    maker = await t.user('maker', 'creator');
    fan = await t.user('fan');
    curator = await t.user('cura', 'curator');
    admin = await t.user('boss', 'admin');
    const [app] = await t.sql<{ id: string }[]>`
      insert into apps (slug, name, url, credit_name, credit_url)
      values ('a', 'A', 'https://a.dev', 'A', 'https://a.dev') returning id`;
    const [s] = await t.sql<{ id: string }[]>`
      insert into screens (app_id, image_url, width, height) values (${app!.id}, '/x.webp', 1, 1) returning id`;
    const [p] = await t.sql<{ id: string }[]>`
      insert into patterns (slug, screen_id, creator_id, title, prompt, status)
      values ('pricing', ${s!.id}, ${maker}, 'Pricing', 'x', 'published') returning id`;
    pattern = p!.id;
    const [sy] = await t.sql<{ id: string }[]>`
      insert into systems (slug, name, owner_id, creator_id, source, status)
      values ('calm', 'Calm', ${maker}, ${maker}, 'creator', 'published') returning id`;
    system = sy!.id;
  });
  afterAll(async () => t.drop());

  const notes = (user: string, kind?: string) =>
    t.sql<Note[]>`select kind, payload from notifications where user_id = ${user}
      and (${kind ?? null}::text is null or kind = ${kind ?? null}) order by created_at`;

  it('a new follower notifies the creator once', async () => {
    await t.asUser(
      fan,
      (tx) => tx`insert into follows (user_id, creator_id) values (${fan}, ${maker})`,
    );
    const n = await notes(maker, 'new_follower');
    expect(n).toHaveLength(1);
    expect(n[0]!.payload).toMatchObject({ followerId: fan, handle: 'fan' });
  });

  it('comments notify the owner, but not when they comment on their own work', async () => {
    await t.asUser(
      fan,
      (tx) =>
        tx`insert into comments (user_id, item_type, item_id, body) values (${fan}, 'pattern', ${pattern}, 'Nice')`,
    );
    await t.asUser(
      maker,
      (tx) =>
        tx`insert into comments (user_id, item_type, item_id, body) values (${maker}, 'pattern', ${pattern}, 'Thanks')`,
    );
    await t.asUser(
      fan,
      (tx) =>
        tx`insert into comments (user_id, item_type, item_id, body) values (${fan}, 'system', ${system}, 'Calm indeed')`,
    );
    const n = await notes(maker, 'comment');
    expect(n.map((x) => [x.payload.itemType, x.payload.slug])).toEqual([
      ['pattern', 'pricing'],
      ['system', 'calm'],
    ]);
  });

  it('an approved application notifies the applicant once', async () => {
    await t.asUser(
      fan,
      (tx) =>
        tx`insert into creator_applications (profile_id, portfolio_url) values (${fan}, 'https://fan.dev')`,
    );
    const [a] = await t.sql<
      { id: string }[]
    >`select id from creator_applications where profile_id = ${fan}`;
    await t.asUser(curator, (tx) => tx`select review_creator_application(${a!.id}, true)`);
    await t.sql`update creator_applications set note = 'edited' where id = ${a!.id}`;
    expect(await notes(fan, 'creator_approved')).toHaveLength(1);
  });

  it('featuring a pattern notifies its creator once', async () => {
    await t.asUser(
      curator,
      (tx) => tx`update patterns set featured_at = now() where id = ${pattern}`,
    );
    await t.asUser(
      curator,
      (tx) =>
        tx`update patterns set featured_at = now() + interval '1 minute' where id = ${pattern}`,
    );
    const n = await notes(maker, 'featured');
    expect(n).toHaveLength(1);
    expect(n[0]!.payload).toMatchObject({ itemId: pattern, title: 'Pricing' });
  });

  it('pull milestones fire once when crossed by a batch insert, with a badge', async () => {
    const batch = (count: number) =>
      t.asAnon(
        (tx) => tx`insert into pulls (item_type, item_id, creator_id, source)
          select 'pattern', ${pattern}::uuid, ${maker}::uuid, 'mcp' from generate_series(1, ${count}::int)`,
      );
    await batch(99);
    expect(await notes(maker, 'pull_milestone')).toHaveLength(0);
    await batch(2);
    await batch(5);
    let n = await notes(maker, 'pull_milestone');
    expect(n.map((x) => x.payload.milestone)).toEqual([100]);
    await batch(1000);
    await batch(10);
    n = await notes(maker, 'pull_milestone');
    expect(n.map((x) => x.payload.milestone)).toEqual([100, 1000]);
    const [p] = await t.sql<
      { badges: string[] }[]
    >`select badges from profiles where id = ${maker}`;
    expect(p!.badges.filter((b) => b.startsWith('pulled_'))).toEqual(['pulled_100', 'pulled_1000']);
  });

  it('crossing two milestones in one batch notifies both', async () => {
    const other = await t.user('other', 'creator');
    await t.sql`insert into pulls (item_type, source, creator_id)
      select 'pattern', 'copy', ${other}::uuid from generate_series(1, 10000)`;
    const n = await notes(other, 'pull_milestone');
    expect(n.map((x) => x.payload.milestone).sort((a, b) => Number(a) - Number(b))).toEqual([
      100, 1000, 10000,
    ]);
  });

  it('only the owner reads notifications; clients cannot call notify()', async () => {
    expect(
      (await t.asUser(fan, (tx) => tx`select * from notifications where user_id = ${maker}`))
        .length,
    ).toBe(0);
    expect((await t.asUser(maker, (tx) => tx`select * from notifications`)).length).toBeGreaterThan(
      0,
    );
    await expect(
      t.asUser(fan, (tx) => tx`select notify(${fan}::uuid, 'featured', '{}'::jsonb)`),
    ).rejects.toThrow();
  });

  it('the email outbox is admin-read only', async () => {
    await t.sql`insert into email_outbox (user_id, to_email, kind, subject, html, text)
      values (${maker}, 'maker@test.dev', 'featured', 'Featured', '<p>x</p>', 'x')`;
    expect((await t.asUser(maker, (tx) => tx`select * from email_outbox`)).length).toBe(0);
    expect((await t.asUser(admin, (tx) => tx`select * from email_outbox`)).length).toBe(1);
    await expect(
      t.asUser(
        maker,
        (tx) =>
          tx`insert into email_outbox (to_email, kind, subject, html, text) values ('a@b.c', 'x', 's', 'h', 't')`,
      ),
    ).rejects.toThrow();
  });
});
