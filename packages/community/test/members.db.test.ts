import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { freshDb, type TestDb } from './db';

describe('comments, reports, collections, featuring log, GDPR', () => {
  let t: TestDb;
  let member = '';
  let other = '';
  let curator = '';
  let screenId = '';
  let patternId = '';
  beforeAll(async () => {
    t = await freshDb();
    member = await t.user('mem');
    other = await t.user('oth');
    curator = await t.user('cur', 'curator');
    const [app] = await t.sql<
      { id: string }[]
    >`insert into apps (slug, name, url, credit_name, credit_url) values ('a', 'A', 'https://a.dev', 'A', 'https://a.dev') returning id`;
    const [s] = await t.sql<
      { id: string }[]
    >`insert into screens (app_id, image_url, width, height) values (${app!.id}, '/x.webp', 1, 1) returning id`;
    screenId = s!.id;
    const [p] = await t.sql<
      { id: string }[]
    >`insert into patterns (slug, screen_id, title, prompt, status) values ('p', ${screenId}, 'P', 'x', 'published') returning id`;
    patternId = p!.id;
  });
  afterAll(async () => t.drop());

  const comment = (who: string, body: string, parent: string | null = null, itemId = screenId) =>
    t.asUser(
      who,
      (tx) =>
        tx<
          { id: string }[]
        >`insert into comments (user_id, item_type, item_id, body, parent_id) values (${who}, 'screen', ${itemId}, ${body}, ${parent}) returning id`,
    );

  it('threads replies on the same item only', async () => {
    const [root] = await comment(member, 'root');
    await comment(other, 'reply', root!.id);
    await expect(comment(other, 'elsewhere', root!.id, patternId)).rejects.toThrow(/same item/);
  });

  it('rate limits comments to 10 per hour per member', async () => {
    for (let i = 0; i < 8; i++) await comment(member, `c${i}`);
    await comment(member, 'ninth and tenth');
    await expect(comment(member, 'eleventh')).rejects.toThrow(/rate limited/);
    await t.asUser(
      curator,
      (tx) =>
        tx`insert into comments (user_id, item_type, item_id, body) values (${curator}, 'screen', ${screenId}, 'curators are not limited')`,
    );
  });

  it('only curators hide comments; authors remove their own', async () => {
    const [c] = await t.sql<
      { id: string }[]
    >`select id from comments where user_id = ${other} limit 1`;
    await expect(
      t.asUser(other, (tx) => tx`update comments set status = 'hidden' where id = ${c!.id}`),
    ).rejects.toThrow(/only curators/);
    await expect(
      t.asUser(member, (tx) => tx`update comments set body = 'x' where id = ${c!.id} returning id`),
    ).resolves.toHaveLength(0);
    await t.asUser(curator, (tx) => tx`update comments set status = 'hidden' where id = ${c!.id}`);
    expect(await t.asAnon((tx) => tx`select id from comments where id = ${c!.id}`)).toHaveLength(0);
    await t
      .asUser(other, (tx) => tx`update comments set status = 'removed' where id = ${c!.id}`)
      .catch(() => undefined);
    const [mine] = await comment(other, 'mine');
    await t.asUser(
      other,
      (tx) => tx`update comments set status = 'removed' where id = ${mine!.id}`,
    );
  });

  it('reports need a reason and are curator-only to read', async () => {
    await expect(
      t.asUser(
        member,
        (tx) =>
          tx`insert into reports (user_id, item_type, item_id, reason) values (${member}, 'screen', ${screenId}, '')`,
      ),
    ).rejects.toThrow();
    await t.asUser(
      member,
      (tx) =>
        tx`insert into reports (user_id, item_type, item_id, reason) values (${member}, 'screen', ${screenId}, 'not credited')`,
    );
    expect(await t.asUser(member, (tx) => tx`select * from reports`)).toHaveLength(0);
    expect(await t.asUser(curator, (tx) => tx`select * from reports`)).toHaveLength(1);
  });

  it('reorders collection items densely, owner only', async () => {
    const [c] = await t.asUser(
      member,
      (tx) =>
        tx<
          { id: string }[]
        >`insert into collections (owner_id, title) values (${member}, 'C') returning id`,
    );
    const items = [screenId, patternId, '00000000-0000-0000-0000-000000000001'];
    for (const [i, id] of items.entries())
      await t.asUser(
        member,
        (tx) =>
          tx`insert into collection_items (collection_id, item_type, item_id, position) values (${c!.id}, ${i === 1 ? 'pattern' : 'screen'}, ${id}, ${i})`,
      );
    await t.asUser(
      member,
      (tx) => tx`select move_collection_item(${c!.id}, 'screen', ${screenId}, 2)`,
    );
    const rows = await t.asUser(
      member,
      (tx) =>
        tx<
          { item_id: string; position: number }[]
        >`select item_id, position from collection_items where collection_id = ${c!.id} order by position`,
    );
    expect(rows.map((r) => r.item_id)).toEqual([patternId, items[2], screenId]);
    expect(rows.map((r) => r.position)).toEqual([0, 1, 2]);
    await t
      .asUser(other, (tx) => tx`select move_collection_item(${c!.id}, 'screen', ${screenId}, 0)`)
      .catch(() => undefined);
    const after = await t.sql<
      { item_id: string }[]
    >`select item_id from collection_items where collection_id = ${c!.id} order by position`;
    expect(after.map((r) => r.item_id)).toEqual([patternId, items[2], screenId]);
  });

  it('logs featuring decisions publicly', async () => {
    await t.asUser(
      curator,
      (tx) => tx`update patterns set featured_at = now() where id = ${patternId}`,
    );
    const log = await t.asAnon(
      (tx) =>
        tx<{ action: string; curator_id: string }[]>`select action, curator_id from featuring_log`,
    );
    expect(log).toEqual([{ action: 'featured', curator_id: curator }]);
    await expect(
      t.asUser(
        member,
        (tx) =>
          tx`insert into featuring_log (item_type, item_id, action) values ('pattern', ${patternId}, 'featured')`,
      ),
    ).rejects.toThrow();
  });

  it('exports and deletes only my data', async () => {
    await t.asUser(
      member,
      (tx) =>
        tx`insert into saves (user_id, item_type, item_id) values (${member}, 'screen', ${screenId})`,
    );
    await t.asAnon(
      (tx) =>
        tx`insert into pulls (item_type, item_id, source) values ('screen', ${screenId}, 'copy')`,
    );
    await t.sql`insert into pulls (item_type, item_id, source, user_id) values ('screen', ${screenId}, 'copy', ${member})`;
    const [r] = await t.asUser(
      member,
      (tx) => tx<{ d: Record<string, unknown> }[]>`select export_my_data() as d`,
    );
    const d = r!.d as { email: string; saves: unknown[]; pulls: unknown[]; comments: unknown[] };
    expect(d.email).toBe('mem@test.dev');
    expect(d.saves).toHaveLength(1);
    expect(d.pulls).toHaveLength(1);
    expect(d.comments.length).toBeGreaterThan(5);
    await expect(t.asAnon((tx) => tx`select export_my_data()`)).rejects.toThrow();
    await expect(t.asUser(member, (tx) => tx`select delete_my_account('wrong')`)).rejects.toThrow(
      /confirmation/,
    );
    await t.asUser(member, (tx) => tx`select delete_my_account('mem')`);
    expect(await t.sql`select id from profiles where id = ${member}`).toHaveLength(0);
    expect(await t.sql`select id from auth.users where id = ${member}`).toHaveLength(0);
    const [{ c }] = (await t.sql<{ c: string }[]>`select count(*) as c from pulls`) as [
      { c: string },
    ];
    expect(Number(c)).toBe(2);
  });
});
