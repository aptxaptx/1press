import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashInviteCode } from '../src/invites';
import { freshDb, type TestDb } from './db';

describe('creator schema and RLS', () => {
  let t: TestDb;
  let member = '';
  let other = '';
  let curator = '';
  let creator = '';
  beforeAll(async () => {
    t = await freshDb();
    member = await t.user('member1');
    other = await t.user('other1');
    curator = await t.user('cura', 'curator');
    creator = await t.user('maker');
  });
  afterAll(async () => t.drop());

  it('members apply once; others cannot see the application', async () => {
    await t.asUser(
      member,
      (tx) =>
        tx`insert into creator_applications (profile_id, portfolio_url) values (${member}, 'https://a.dev')`,
    );
    await expect(
      t.asUser(
        member,
        (tx) =>
          tx`insert into creator_applications (profile_id, portfolio_url) values (${member}, 'https://b.dev')`,
      ),
    ).rejects.toThrow();
    expect((await t.asUser(other, (tx) => tx`select * from creator_applications`)).length).toBe(0);
  });

  it('members cannot approve their own application; curators can and grant the founding badge', async () => {
    const [a] = await t.sql<
      { id: string }[]
    >`select id from creator_applications where profile_id = ${member}`;
    await expect(
      t.asUser(member, (tx) => tx`select review_creator_application(${a!.id}, true)`),
    ).rejects.toThrow(/only curators/);
    await t.asUser(curator, (tx) => tx`select review_creator_application(${a!.id}, true)`);
    const [p] = await t.sql<
      { role: string; badges: string[]; founding_number: number }[]
    >`select role, badges, founding_number from profiles where id = ${member}`;
    expect(p).toMatchObject({ role: 'creator', badges: ['founding'], founding_number: 1 });
    await expect(
      t.asUser(curator, (tx) => tx`select review_creator_application(${a!.id}, false)`),
    ).rejects.toThrow(/already reviewed/);
  });

  it('members cannot call grant_creator directly', async () => {
    await expect(t.asUser(other, (tx) => tx`select grant_creator(${other})`)).rejects.toThrow();
  });

  it('invites skip review and can only be used by one person', async () => {
    await t.asUser(
      curator,
      (tx) =>
        tx`insert into creator_invites (code_hash, created_by) values (${hashInviteCode('secret-code')}, ${curator})`,
    );
    expect((await t.asUser(member, (tx) => tx`select * from creator_invites`)).length).toBe(0);
    const [r] = await t.asUser(
      creator,
      (tx) => tx<{ n: number }[]>`select redeem_creator_invite('secret-code') as n`,
    );
    expect(r!.n).toBe(2);
    await expect(
      t.asUser(other, (tx) => tx`select redeem_creator_invite('secret-code')`),
    ).rejects.toThrow(/already used/);
    await expect(t.asUser(other, (tx) => tx`select redeem_creator_invite('nope')`)).rejects.toThrow(
      /not found/,
    );
    await expect(
      t.asAnon((tx) => tx`select redeem_creator_invite('secret-code')`),
    ).rejects.toThrow();
  });

  it('founding numbers stop at 100', async () => {
    await t.sql`update profiles set founding_number = 100 where id = ${curator}`;
    const late = await t.user('late');
    const [r] = await t.sql<{ n: number | null }[]>`select grant_creator(${late}) as n`;
    expect(r!.n).toBeNull();
    const [p] = await t.sql<
      { role: string; badges: string[] }[]
    >`select role, badges from profiles where id = ${late}`;
    expect(p).toEqual({ role: 'creator', badges: [] });
  });

  it('creator_stats matches the pulls, follows and saves tables', async () => {
    const [app] = await t.sql<
      { id: string }[]
    >`insert into apps (slug, name, url, credit_name, credit_url) values ('a', 'A', 'https://a.dev', 'A', 'https://a.dev') returning id`;
    const [s] = await t.sql<
      { id: string }[]
    >`insert into screens (app_id, image_url, width, height) values (${app!.id}, '/x.webp', 1, 1) returning id`;
    const [pt] = await t.sql<
      { id: string }[]
    >`insert into patterns (slug, screen_id, creator_id, title, prompt, status) values ('p', ${s!.id}, ${member}, 'P', 'x', 'published') returning id`;
    for (let i = 0; i < 3; i++)
      await t.asAnon(
        (tx) =>
          tx`insert into pulls (item_type, item_id, creator_id, source) values ('pattern', ${pt!.id}, ${member}, 'copy')`,
      );
    await t.sql`insert into pulls (item_type, item_id, creator_id, source, created_at) values ('pattern', ${pt!.id}, ${member}, 'mcp', now() - interval '30 days')`;
    await t.asUser(
      other,
      (tx) => tx`insert into follows (user_id, creator_id) values (${other}, ${member})`,
    );
    await t.asUser(
      other,
      (tx) =>
        tx`insert into saves (user_id, item_type, item_id) values (${other}, 'pattern', ${pt!.id})`,
    );
    const [stats] = await t.asAnon(
      (tx) =>
        tx<
          { pulls: string; pulls_7d: string; followers: string; saves: string }[]
        >`select * from creator_stats where creator_id = ${member}`,
    );
    const [raw] = await t.sql<
      { c: string }[]
    >`select count(*) as c from pulls where creator_id = ${member}`;
    expect(Number(stats!.pulls)).toBe(Number(raw!.c));
    expect([Number(stats!.pulls_7d), Number(stats!.followers), Number(stats!.saves)]).toEqual([
      3, 1, 1,
    ]);
  });
});
