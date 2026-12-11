import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sampleSystem } from '../src/systems';
import { freshDb, type TestDb } from './db';

describe('design system versions, forks and pulls', () => {
  let t: TestDb;
  let owner = '';
  let other = '';
  let curator = '';
  let admin = '';
  let systemId = '';
  let v1 = '';
  let v2 = '';
  const s = sampleSystem();

  const publish = (who: string, id: string, prompt = s.prompt) =>
    t.asUser(
      who,
      (tx) => tx<{ id: string }[]>`
        select publish_system_version(${id}, ${tx.json(s.tokens as never)}, ${tx.json(s.components as never)},
          ${tx.json(s.rules)}, ${prompt}) as id`,
    );

  beforeAll(async () => {
    t = await freshDb();
    owner = await t.user('owner', 'creator');
    other = await t.user('other');
    curator = await t.user('cura', 'curator');
    admin = await t.user('boss', 'admin');
    const [row] = await t.asUser(
      owner,
      (tx) => tx<{ id: string }[]>`
        insert into systems (slug, name, owner_id, creator_id, source, visibility, status)
        values ('quiet-violet', 'Quiet Violet', ${owner}, ${owner}, 'creator', 'public', 'draft')
        returning id`,
    );
    systemId = row!.id;
  });
  afterAll(async () => t.drop());

  it('publish creates version 1, then 2, and moves current_version_id', async () => {
    const [a] = await publish(owner, systemId);
    v1 = a!.id;
    const [b] = await publish(owner, systemId, 'Second prompt.');
    v2 = b!.id;
    const versions = await t.sql<{ id: string; version: number; prompt: string }[]>`
      select id, version, prompt from system_versions where system_id = ${systemId} order by version`;
    expect(versions.map((v) => [v.id, v.version])).toEqual([
      [v1, 1],
      [v2, 2],
    ]);
    expect(versions[1]!.prompt).toBe('Second prompt.');
    const [sys] = await t.sql<{ current_version_id: string }[]>`
      select current_version_id from systems where id = ${systemId}`;
    expect(sys!.current_version_id).toBe(v2);
  });

  it('curators can publish; non-owners and visitors cannot', async () => {
    await expect(publish(other, systemId)).rejects.toThrow(/only the owner or a curator/);
    await expect(
      t.asAnon((tx) => tx`select publish_system_version(${systemId}, '{}', '[]', '[]', 'x')`),
    ).rejects.toThrow(/permission denied/);
    // approve and make it public, then the curator publishes version 3
    await t.sql`update systems set status = 'published' where id = ${systemId}`;
    const [c] = await publish(curator, systemId);
    const [row] = await t.sql<{ version: number }[]>`
      select version from system_versions where id = ${c!.id}`;
    expect(row!.version).toBe(3);
    // the owner of an approved public system can still publish a new version
    const [d] = await publish(owner, systemId);
    expect(d!.id).toBeTruthy();
  });

  it('rejects bad payloads', async () => {
    await expect(
      t.asUser(
        owner,
        (tx) => tx`select publish_system_version(${systemId}, '[]', '[]', '[]', 'x')`,
      ),
    ).rejects.toThrow(/tokens must be an object/);
    await expect(
      t.asUser(
        owner,
        (tx) => tx`select publish_system_version(${systemId}, '{}', '[]', '[]', '  ')`,
      ),
    ).rejects.toThrow(/prompt is required/);
  });

  it('versions are immutable for owners', async () => {
    const updated = await t.asUser(
      owner,
      (tx) => tx`update system_versions set prompt = 'changed' where id = ${v1} returning id`,
    );
    expect(updated.length).toBe(0);
    const deleted = await t.asUser(
      owner,
      (tx) => tx`delete from system_versions where id = ${v1} returning id`,
    );
    expect(deleted.length).toBe(0);
  });

  it('current_version_id must belong to the system', async () => {
    const [other_sys] = await t.asUser(
      owner,
      (tx) => tx<{ id: string }[]>`
        insert into systems (slug, name, owner_id, source, visibility, status)
        values ('scratch', 'Scratch', ${owner}, 'creator', 'private', 'draft') returning id`,
    );
    await expect(
      t.asUser(
        owner,
        (tx) => tx`update systems set current_version_id = ${v1} where id = ${other_sys!.id}`,
      ),
    ).rejects.toThrow(/must be a version of this system/);
  });

  let forkId = '';
  it('fork copies the current version into a private system with forked_from set', async () => {
    const [f] = await t.asUser(
      other,
      (tx) => tx<{ id: string }[]>`select fork_system(${systemId}, 'my-violet', 'My Violet') as id`,
    );
    forkId = f!.id;
    const [fork] = await t.sql<
      {
        owner_id: string;
        creator_id: string;
        source: string;
        visibility: string;
        status: string;
        forked_from: string;
        current_version_id: string;
      }[]
    >`select * from systems where id = ${forkId}`;
    expect(fork).toMatchObject({
      owner_id: other,
      creator_id: other,
      source: 'fork',
      visibility: 'private',
      status: 'published',
      forked_from: systemId,
    });
    const [ver] = await t.sql<{ version: number; prompt: string; tokens: unknown }[]>`
      select version, prompt, tokens from system_versions where id = ${fork!.current_version_id}`;
    expect(ver!.version).toBe(1);
    expect(ver!.tokens).toEqual(s.tokens);
  });

  it('private forks are readable only by their owner and curators', async () => {
    const seen = async (fn: () => Promise<readonly unknown[]>) => (await fn()).length;
    expect(
      await seen(() => t.asUser(other, (tx) => tx`select id from systems where id = ${forkId}`)),
    ).toBe(1);
    expect(
      await seen(() => t.asUser(owner, (tx) => tx`select id from systems where id = ${forkId}`)),
    ).toBe(0);
    expect(
      await seen(() => t.asAnon((tx) => tx`select id from systems where id = ${forkId}`)),
    ).toBe(0);
    expect(
      await seen(() =>
        t.asUser(owner, (tx) => tx`select id from system_versions where system_id = ${forkId}`),
      ),
    ).toBe(0);
    expect(
      await seen(() => t.asUser(curator, (tx) => tx`select id from systems where id = ${forkId}`)),
    ).toBe(1);
    // private forks are not listed on the original
    expect(
      await seen(() =>
        t.asAnon((tx) => tx`select id from system_forks where original_id = ${systemId}`),
      ),
    ).toBe(0);
  });

  it('nobody can fork what they cannot read, and visitors cannot fork', async () => {
    await expect(
      t.asUser(owner, (tx) => tx`select fork_system(${forkId}, 'stolen', 'Stolen')`),
    ).rejects.toThrow(/system not found/);
    await expect(
      t.asAnon((tx) => tx`select fork_system(${systemId}, 'anon-fork', 'Anon')`),
    ).rejects.toThrow(/permission denied/);
  });

  it('fork owners cannot remove the credit to the original', async () => {
    await expect(
      t.asUser(other, (tx) => tx`update systems set forked_from = null where id = ${forkId}`),
    ).rejects.toThrow(/only curators can change credit/);
    await expect(
      t.asUser(other, (tx) => tx`update systems set creator_id = ${owner} where id = ${forkId}`),
    ).rejects.toThrow(/only curators can change credit/);
    // renaming is fine
    await t.asUser(other, (tx) => tx`update systems set name = 'Violet Two' where id = ${forkId}`);
  });

  it('public forks are listed on the original once approved', async () => {
    await t.asUser(
      curator,
      (tx) => tx`update systems set visibility = 'public' where id = ${forkId}`,
    );
    const rows = await t.asAnon(
      (tx) => tx<{ id: string; owner_handle: string }[]>`
        select id, owner_handle from system_forks where original_id = ${systemId}`,
    );
    expect(rows).toEqual([{ id: forkId, owner_handle: 'other' }]);
  });

  it('pulls record the version that was pulled', async () => {
    await t.asAnon((tx) => tx`select log_system_pull(${systemId}, 'export', 'cursor')`);
    await t.asUser(other, (tx) => tx`select log_system_pull(${systemId}, 'mcp', 'claude', ${v1})`);
    // direct inserts can carry version_id as well (creator_id is filled from the system)
    await t.asUser(
      other,
      (tx) => tx`insert into pulls (item_type, item_id, version_id, user_id, source)
        values ('system', ${systemId}, ${v2}, ${other}, 'copy')`,
    );
    await expect(
      t.asAnon((tx) => tx`select log_system_pull(${systemId}, 'export', null, ${forkId})`),
    ).rejects.toThrow(/version not found/);

    const [current] = await t.sql<{ current_version_id: string }[]>`
      select current_version_id from systems where id = ${systemId}`;
    const pulls = await t.asUser(
      admin,
      (tx) => tx<
        { version_id: string; creator_id: string; user_id: string | null; source: string }[]
      >`
        select version_id, creator_id, user_id, source from pulls where item_id = ${systemId} order by id`,
    );
    expect(pulls).toEqual([
      {
        version_id: current!.current_version_id,
        creator_id: owner,
        user_id: null,
        source: 'export',
      },
      { version_id: v1, creator_id: owner, user_id: other, source: 'mcp' },
      { version_id: v2, creator_id: owner, user_id: other, source: 'copy' },
    ]);
  });

  it('deleting an original keeps its forks and clears forked_from', async () => {
    await t.asUser(owner, (tx) => tx`delete from systems where id = ${systemId}`);
    const [fork] = await t.sql<{ forked_from: string | null }[]>`
      select forked_from from systems where id = ${forkId}`;
    expect(fork!.forked_from).toBeNull();
  });
});
