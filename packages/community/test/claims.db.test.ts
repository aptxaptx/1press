import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { freshDb, type TestDb } from './db';

describe('claims and credit', () => {
  let t: TestDb;
  let owner = '';
  let rival = '';
  let curator = '';
  let creator = '';
  let app = '';
  let screen = '';
  let explorerPattern = '';
  let creatorPattern = '';
  let claim = '';
  beforeAll(async () => {
    t = await freshDb();
    owner = await t.user('owner');
    rival = await t.user('rival');
    curator = await t.user('cura', 'curator');
    creator = await t.user('maker', 'creator');
    const [a] = await t.sql<{ id: string }[]>`
      insert into apps (slug, name, url, credit_name, credit_url)
      values ('acme', 'Acme', 'https://acme.dev', 'Acme', 'https://acme.dev') returning id`;
    app = a!.id;
    const [s] = await t.sql<{ id: string }[]>`
      insert into screens (app_id, image_url, width, height) values (${app}, '/x.webp', 1, 1) returning id`;
    screen = s!.id;
    const ps = await t.sql<{ id: string }[]>`
      insert into patterns (slug, screen_id, creator_id, title, prompt, status) values
        ('explorer', ${screen}, null, 'E', 'x', 'published'),
        ('by-maker', ${screen}, ${creator}, 'M', 'x', 'published') returning id`;
    explorerPattern = ps[0]!.id;
    creatorPattern = ps[1]!.id;
  });
  afterAll(async () => t.drop());

  it('claimants file and read their own claims; others cannot', async () => {
    const [c] = await t.asUser(
      owner,
      (tx) => tx<{ id: string; token: string; status: string }[]>`
        insert into claims (user_id, item_type, item_id, domain, method)
        values (${owner}, 'app', ${app}, 'acme.dev', 'dns') returning id, token, status`,
    );
    claim = c!.id;
    expect(c!.token).toMatch(/^[a-f0-9]{32}$/);
    expect(c!.status).toBe('pending');
    expect((await t.asUser(rival, (tx) => tx`select * from claims`)).length).toBe(0);
    expect((await t.asUser(curator, (tx) => tx`select * from claims`)).length).toBe(1);
    await expect(
      t.asUser(
        rival,
        (tx) => tx`insert into claims (user_id, item_type, item_id, domain, method, status)
          values (${rival}, 'app', ${app}, 'acme.dev', 'dns', 'approved')`,
      ),
    ).rejects.toThrow();
    await t.asUser(owner, (tx) => tx`update claims set status = 'approved' where id = ${claim}`);
    const [still] = await t.sql<
      { status: string }[]
    >`select status from claims where id = ${claim}`;
    expect(still!.status).toBe('pending');
  });

  it('only curators approve, and only verified claims', async () => {
    await expect(t.asUser(curator, (tx) => tx`select approve_claim(${claim})`)).rejects.toThrow(
      /not verified/,
    );
    await t.sql`update claims set status = 'verified', verified_at = now() where id = ${claim}`;
    await expect(t.asUser(owner, (tx) => tx`select approve_claim(${claim})`)).rejects.toThrow(
      /only curators/,
    );
    await expect(t.asAnon((tx) => tx`select approve_claim(${claim})`)).rejects.toThrow();
  });

  it('approval moves credit to the claimant and new pulls credit them', async () => {
    const [rc] = await t.asUser(
      rival,
      (tx) => tx<{ id: string }[]>`insert into claims (user_id, item_type, item_id, domain, method)
        values (${rival}, 'app', ${app}, 'acme.dev', 'email') returning id`,
    );
    expect(
      (await t.sql`select creator_for_item('pattern', ${explorerPattern})`)[0]!.creator_for_item,
    ).toBeNull();
    await t.asUser(curator, (tx) => tx`select approve_claim(${claim})`);

    const [a] = await t.sql<
      { claimed_by: string }[]
    >`select claimed_by from apps where id = ${app}`;
    expect(a!.claimed_by).toBe(owner);
    const pats = await t.sql<
      { id: string; creator_id: string }[]
    >`select id, creator_id from patterns`;
    expect(pats.find((p) => p.id === explorerPattern)!.creator_id).toBe(owner);
    expect(pats.find((p) => p.id === creatorPattern)!.creator_id).toBe(creator);

    const credit = await t.asAnon(
      (tx) =>
        tx<
          { p: string; s: string; m: string }[]
        >`select creator_for_item('pattern', ${explorerPattern}) as p,
        creator_for_item('screen', ${screen}) as s, creator_for_item('pattern', ${creatorPattern}) as m`,
    );
    expect(credit[0]).toEqual({ p: owner, s: owner, m: creator });

    await t.asAnon(
      (tx) =>
        tx`insert into pulls (item_type, item_id, source) values ('pattern', ${explorerPattern}, 'mcp')`,
    );
    const [pull] = await t.sql<
      { creator_id: string }[]
    >`select creator_id from pulls order by id desc limit 1`;
    expect(pull!.creator_id).toBe(owner);

    const [r] = await t.sql<{ status: string }[]>`select status from claims where id = ${rc!.id}`;
    expect(r!.status).toBe('rejected');
    const [n] = await t.sql<
      { kind: string }[]
    >`select kind from notifications where user_id = ${owner}`;
    expect(n!.kind).toBe('claim_approved');
  });

  it('a pattern credited to another creator cannot be claimed away', async () => {
    // The claim guard (20261211170000) refuses to file it at all.
    await expect(
      t.asUser(
        rival,
        (tx) => tx`insert into claims (user_id, item_type, item_id, domain, method)
          values (${rival}, 'pattern', ${creatorPattern}, 'acme.dev', 'dns')`,
      ),
    ).rejects.toThrow(/already/);
    // And approve_claim still refuses one that predates the guard.
    const [c] = await t.sql<
      { id: string }[]
    >`insert into claims (user_id, item_type, item_id, domain, method)
        values (${rival}, 'pattern', ${creatorPattern}, 'acme.dev', 'dns') returning id`;
    await t.sql`update claims set status = 'verified' where id = ${c!.id}`;
    await expect(t.asUser(curator, (tx) => tx`select approve_claim(${c!.id})`)).rejects.toThrow(
      /another creator/,
    );
    await t.asUser(curator, (tx) => tx`select reject_claim(${c!.id}, 'not yours')`);
    const [r] = await t.sql<
      { status: string; reason: string }[]
    >`select status, reason from claims where id = ${c!.id}`;
    expect(r).toEqual({ status: 'rejected', reason: 'not yours' });
  });
});
