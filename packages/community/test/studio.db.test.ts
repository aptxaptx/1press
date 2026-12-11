import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { freshDb, type TestDb } from './db';

describe('studio drafts and review', () => {
  let t: TestDb;
  let mira = '';
  let other = '';
  let member = '';
  let curator = '';
  let pattern = '';
  let screen = '';

  beforeAll(async () => {
    t = await freshDb();
    mira = await t.user('mira', 'creator');
    other = await t.user('other', 'creator');
    member = await t.user('sam');
    curator = await t.user('cura', 'curator');
    const ids = await t.asUser(mira, async (tx) => {
      const [{ app }] = (await tx`select studio_app() as app`) as unknown as [{ app: string }];
      const [s] = await tx<
        { id: string }[]
      >`insert into screens (app_id, image_url, width, height, source, status, created_by)
        values (${app}, '/media/studio/m/a.png', 1440, 900, 'creator', 'draft', ${mira}) returning id`;
      const [p] = await tx<
        { id: string }[]
      >`insert into patterns (slug, screen_id, creator_id, title, prompt, status)
        values ('calm-1', ${s!.id}, ${mira}, 'Calm', '', 'draft') returning id`;
      return { screen: s!.id, pattern: p!.id };
    });
    pattern = ids.pattern;
    screen = ids.screen;
  });
  afterAll(async () => t.drop());

  it('keeps drafts private to their creator and curators', async () => {
    const seen = async (fn: typeof t.asAnon) =>
      fn(
        async (tx) =>
          (await tx`select id from patterns where id = ${pattern}`).length +
          (await tx`select id from screens where id = ${screen}`).length,
      );
    expect(await seen(t.asAnon)).toBe(0);
    expect(await seen((f) => t.asUser(member, f))).toBe(0);
    expect(await seen((f) => t.asUser(other, f))).toBe(0);
    expect(await seen((f) => t.asUser(mira, f))).toBe(2);
    expect(await seen((f) => t.asUser(curator, f))).toBe(2);
  });

  it('lets only the creator edit, and never into a published state', async () => {
    const n = await t.asUser(
      other,
      (tx) => tx`update patterns set title = 'Mine' where id = ${pattern}`,
    );
    expect(n.count).toBe(0);
    await expect(
      t.asUser(mira, (tx) => tx`update patterns set status = 'published' where id = ${pattern}`),
    ).rejects.toThrow();
    await expect(
      t.asUser(mira, (tx) => tx`update patterns set featured_at = now() where id = ${pattern}`),
    ).rejects.toThrow(/only curators/);
    await t.asUser(
      mira,
      (tx) => tx`update patterns set status = 'review', prompt = 'Build it' where id = ${pattern}`,
    );
    await expect(
      t.asUser(
        member,
        (
          tx,
        ) => tx`insert into screens (app_id, image_url, width, height, source, status, created_by)
        values ((select id from apps limit 1), '/x.png', 1, 1, 'creator', 'draft', ${member})`,
      ),
    ).rejects.toThrow();
  });

  it('publishes the pattern, its screen and the studio app on approval', async () => {
    await expect(
      t.asUser(mira, (tx) => tx`select review_pattern(${pattern}, 'approve')`),
    ).rejects.toThrow(/only curators/);
    await expect(
      t.asUser(curator, (tx) => tx`select review_pattern(${pattern}, 'reject')`),
    ).rejects.toThrow(/reason/);
    const [r] = await t.asUser(
      curator,
      (tx) => tx<{ s: string }[]>`select review_pattern(${pattern}, 'approve') as s`,
    );
    expect(r!.s).toBe('published');
    const anon = await t.asAnon(async (tx) => ({
      p: (await tx`select 1 from patterns where id = ${pattern}`).length,
      s: (await tx`select 1 from screens where id = ${screen}`).length,
      a: (await tx`select 1 from apps where slug = 'by-mira'`).length,
    }));
    expect(anon).toEqual({ p: 1, s: 1, a: 1 });
    const notes = await t.sql`select kind from notifications where user_id = ${mira}`;
    expect(notes.map((n) => n.kind)).toEqual(['pattern_approved']);
    const n = await t.asUser(
      mira,
      (tx) => tx`update patterns set title = 'Changed' where id = ${pattern}`,
    );
    expect(n.count).toBe(0);
  });
});

describe('claims', () => {
  let t: TestDb;
  let claimant = '';
  let curator = '';
  let app = '';
  let screen = '';

  beforeAll(async () => {
    t = await freshDb();
    claimant = await t.user('owner');
    curator = await t.user('cura', 'curator');
    const [a] = await t.sql<{ id: string }[]>`
      insert into apps (slug, name, url, credit_name, credit_url)
      values ('acme', 'Acme', 'https://app.acme.dev/home', 'Acme', 'https://acme.dev') returning id`;
    app = a!.id;
    const [s] = await t.sql<{ id: string }[]>`
      insert into screens (app_id, image_url, width, height) values (${app}, '/x.webp', 1, 1) returning id`;
    screen = s!.id;
  });
  afterAll(async () => t.drop());

  const claim = (domain: string) =>
    t.asUser(
      claimant,
      (tx) => tx<{ id: string }[]>`insert into claims (user_id, item_type, item_id, domain, method)
      values (${claimant}, 'app', ${app}, ${domain}, 'dns') returning id`,
    );

  it('only accepts the app domain or a parent of it', async () => {
    await expect(claim('evil.dev')).rejects.toThrow(/own domain/);
    await expect(claim('other-acme.dev')).rejects.toThrow(/own domain/);
    const [ok] = await claim('acme.dev');
    expect(ok!.id).toBeTruthy();
  });

  it('cannot self-verify; approval moves credit so pulls credit the claimant', async () => {
    const n = await t.asUser(
      claimant,
      (tx) => tx`update claims set status = 'verified' where user_id = ${claimant}`,
    );
    expect(n.count).toBe(0);
    // The server verifies the proof on the owner connection.
    await t.sql`update claims set status = 'verified', verified_at = now() where user_id = ${claimant}`;
    const [c] = await t.sql<{ id: string }[]>`select id from claims where user_id = ${claimant}`;
    await t.asUser(curator, (tx) => tx`select approve_claim(${c!.id})`);
    await t.sql`insert into pulls (item_type, item_id, source, client) values ('screen', ${screen}, 'mcp', 'cursor')`;
    const [p] = await t.sql<{ creator_id: string }[]>`select creator_id from pulls`;
    expect(p!.creator_id).toBe(claimant);
    await expect(claim('acme.dev')).rejects.toThrow(/already claimed/);
    const notes = await t.sql`select kind from notifications where user_id = ${claimant}`;
    expect(notes.map((x) => x.kind)).toEqual(['claim_approved']);
  });
});
