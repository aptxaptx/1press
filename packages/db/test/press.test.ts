import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { anonClaims, as, userClaims, type Sql } from '../src/index';
import { freshDb } from './helpers';

describe('press lane: presses, taste_dna, budget_alerts RLS', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>;
  let sql: Sql;
  let member = '';
  let other = '';
  let admin = '';
  let pressId = '';
  let privateId = '';

  beforeAll(async () => {
    ctx = await freshDb();
    sql = ctx.sql;
    const mk = async (e: string) =>
      (await sql<{ id: string }[]>`insert into auth.users (email) values (${e}) returning id`)[0]!
        .id;
    member = await mk('m@test.dev');
    other = await mk('o@test.dev');
    admin = await mk('a@test.dev');
    await sql`update profiles set role = 'admin' where id = ${admin}`;
    pressId = (
      await sql<
        { id: string }[]
      >`insert into presses (user_id, input_url, input_hash, taste_id, visitor_hash, ip_hash, status, score)
      values (${member}, 'https://a.dev', 'u_1', 'linear', 'vh', 'ih', 'done', 70) returning id`
    )[0]!.id;
    privateId = (
      await sql<
        { id: string }[]
      >`insert into presses (user_id, input_hash, taste_id, public, status)
      values (${member}, 'f_1', 'arc', false, 'done') returning id`
    )[0]!.id;
    await sql`insert into taste_dna (domain, status, summary) values ('done.dev', 'done', 'Calm'), ('queued.dev', 'queued', '')`;
  });
  afterAll(async () => ctx.drop());

  it('visitors read public presses but never the hashed visitor ids', async () => {
    const rows = await as(
      anonClaims,
      (tx) => tx<{ id: string }[]>`select id, score from presses`,
      sql,
    );
    expect(rows.map((r) => r.id)).toEqual([pressId]);
    await expect(as(anonClaims, (tx) => tx`select visitor_hash from presses`, sql)).rejects.toThrow(
      /permission denied/,
    );
    await expect(as(anonClaims, (tx) => tx`select ip_hash from presses`, sql)).rejects.toThrow(
      /permission denied/,
    );
  });

  it('private presses are visible to their owner only', async () => {
    const own = await as(
      userClaims(member),
      (tx) => tx<{ id: string }[]>`select id from presses order by created_at`,
      sql,
    );
    expect(own.map((r) => r.id).sort()).toEqual([pressId, privateId].sort());
    const others = await as(
      userClaims(other),
      (tx) => tx<{ id: string }[]>`select id from presses`,
      sql,
    );
    expect(others.map((r) => r.id)).toEqual([pressId]);
  });

  it('visitors can queue a press but not forge a score or images', async () => {
    await as(
      anonClaims,
      (tx) =>
        tx`insert into presses (input_url, input_hash, taste_id) values ('https://b.dev', 'u_2', 'arc')`,
      sql,
    );
    await expect(
      as(
        anonClaims,
        (tx) =>
          tx`insert into presses (input_hash, taste_id, status, score) values ('u_3', 'arc', 'done', 99)`,
        sql,
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      as(
        userClaims(other),
        (tx) =>
          tx`insert into presses (user_id, input_hash, taste_id) values (${member}, 'u_4', 'arc')`,
        sql,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('owners may only change visibility', async () => {
    await as(
      userClaims(member),
      (tx) => tx`update presses set public = false where id = ${pressId}`,
      sql,
    );
    await expect(
      as(userClaims(member), (tx) => tx`update presses set score = 100 where id = ${pressId}`, sql),
    ).rejects.toThrow(/permission denied/);
    const updated = await as(
      userClaims(other),
      (tx) => tx`update presses set public = true where id = ${privateId} returning id`,
      sql,
    );
    expect(updated.length).toBe(0);
    await sql`update presses set public = true where id = ${pressId}`;
  });

  it('Taste DNA shows finished cards only and only admins write', async () => {
    const rows = await as(
      anonClaims,
      (tx) => tx<{ domain: string }[]>`select domain from taste_dna`,
      sql,
    );
    expect(rows.map((r) => r.domain)).toEqual(['done.dev']);
    await expect(
      as(userClaims(member), (tx) => tx`insert into taste_dna (domain) values ('x.dev')`, sql),
    ).rejects.toThrow(/row-level security/);
    await as(userClaims(admin), (tx) => tx`insert into taste_dna (domain) values ('y.dev')`, sql);
  });

  it('rejects malformed domains', async () => {
    await expect(sql`insert into taste_dna (domain) values ('http://x')`).rejects.toThrow(
      /check constraint/,
    );
    await expect(sql`insert into taste_dna (domain) values ('localhost')`).rejects.toThrow(
      /check constraint/,
    );
  });

  it('budget alerts are admin-only and once per day per feature', async () => {
    await sql`insert into budget_alerts (day, feature, spent_cents, budget_cents) values (current_date, 'press', 1600, 2000)`;
    await expect(
      sql`insert into budget_alerts (day, feature, spent_cents, budget_cents) values (current_date, 'press', 1700, 2000)`,
    ).rejects.toThrow(/duplicate key/);
    expect(
      (await as(userClaims(member), (tx) => tx`select * from budget_alerts`, sql)).length,
    ).toBe(0);
    expect((await as(userClaims(admin), (tx) => tx`select * from budget_alerts`, sql)).length).toBe(
      1,
    );
  });
});
