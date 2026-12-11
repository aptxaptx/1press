import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { anonClaims, as, userClaims, type Sql } from '../src/index';
import { freshDb } from './helpers';

describe('press lane: benchmark schema', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>;
  let sql: Sql;
  let member = '';
  let admin = '';
  let a = '';
  let b = '';
  let c = '';

  beforeAll(async () => {
    ctx = await freshDb();
    sql = ctx.sql;
    const mk = async (e: string) =>
      (await sql<{ id: string }[]>`insert into auth.users (email) values (${e}) returning id`)[0]!
        .id;
    member = await mk('m@test.dev');
    admin = await mk('a@test.dev');
    await sql`update profiles set role = 'admin' where id = ${admin}`;
    await sql`insert into benchmark_months (month, status) values ('2026-12', 'voting')`;
    const run = async (model: string, brief: string, w: boolean) =>
      (
        await sql<
          { id: string }[]
        >`insert into benchmark_runs (month, model, brief_slug, with_1press, image_url)
        values ('2026-12', ${model}, ${brief}, ${w}, '/x.webp') returning id`
      )[0]!.id;
    a = await run('claude', 'pricing', true);
    b = await run('claude', 'pricing', false);
    c = await run('claude', 'settings', false);
  });
  afterAll(async () => ctx.drop());

  it('hides raw runs while a month is open, shows them once closed', async () => {
    expect((await as(anonClaims, (tx) => tx`select id from benchmark_runs`, sql)).length).toBe(0);
    expect(
      (await as(userClaims(admin), (tx) => tx`select id from benchmark_runs`, sql)).length,
    ).toBe(3);
    await sql`update benchmark_months set status = 'closed' where month = '2026-12'`;
    expect((await as(anonClaims, (tx) => tx`select id from benchmark_runs`, sql)).length).toBe(3);
    await sql`update benchmark_months set status = 'voting' where month = '2026-12'`;
  });

  it('accepts one vote per voter per unordered pair', async () => {
    await as(
      anonClaims,
      (tx) =>
        tx`insert into benchmark_votes (visitor_hash, run_a, run_b, choice) values ('v1', ${a}, ${b}, ${a})`,
      sql,
    );
    await expect(
      as(
        anonClaims,
        (tx) =>
          tx`insert into benchmark_votes (visitor_hash, run_a, run_b, choice) values ('v1', ${b}, ${a}, ${b})`,
        sql,
      ),
    ).rejects.toThrow(/duplicate key/);
    await as(
      anonClaims,
      (tx) =>
        tx`insert into benchmark_votes (visitor_hash, run_a, run_b, choice) values ('v2', ${b}, ${a}, ${b})`,
      sql,
    );
    await as(
      userClaims(member),
      (tx) =>
        tx`insert into benchmark_votes (voter_id, run_a, run_b, choice) values (${member}, ${a}, ${b}, ${b})`,
      sql,
    );
    await expect(
      as(
        userClaims(member),
        (tx) =>
          tx`insert into benchmark_votes (voter_id, run_a, run_b, choice) values (${member}, ${b}, ${a}, ${a})`,
        sql,
      ),
    ).rejects.toThrow(/duplicate key/);
  });

  it('votes cannot be edited, even by the owner role', async () => {
    await expect(
      as(userClaims(member), (tx) => tx`update benchmark_votes set choice = ${a}`, sql),
    ).rejects.toThrow(/permission denied/);
    await expect(sql`update benchmark_votes set choice = ${b}`).rejects.toThrow(/cannot be edited/);
  });

  it('rejects invalid pairs and choices', async () => {
    await expect(
      sql`insert into benchmark_votes (visitor_hash, run_a, run_b, choice) values ('v3', ${a}, ${c}, ${a})`,
    ).rejects.toThrow(/same brief/);
    await expect(
      sql`insert into benchmark_votes (visitor_hash, run_a, run_b, choice) values ('v3', ${a}, ${a}, ${a})`,
    ).rejects.toThrow(/check constraint/);
    await expect(
      sql`insert into benchmark_votes (visitor_hash, run_a, run_b, choice) values ('v3', ${a}, ${b}, ${c})`,
    ).rejects.toThrow(/check constraint/);
    await expect(
      sql`insert into benchmark_votes (run_a, run_b, choice) values (${a}, ${b}, ${a})`,
    ).rejects.toThrow(/check constraint/);
  });

  it('visitors cannot cast pilot votes or read hashes', async () => {
    await expect(
      as(
        anonClaims,
        (tx) =>
          tx`insert into benchmark_votes (visitor_hash, run_a, run_b, choice, is_pilot) values ('v9', ${a}, ${b}, ${a}, true)`,
        sql,
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      as(userClaims(member), (tx) => tx`select visitor_hash from benchmark_votes`, sql),
    ).rejects.toThrow(/permission denied/);
    const own = await as(userClaims(member), (tx) => tx`select id from benchmark_votes`, sql);
    expect(own.length).toBe(1);
  });

  it('months are public to read and admin-only to write', async () => {
    expect((await as(anonClaims, (tx) => tx`select month from benchmark_months`, sql)).length).toBe(
      1,
    );
    await expect(
      as(
        userClaims(member),
        (tx) => tx`insert into benchmark_months (month) values ('2027-01')`,
        sql,
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(sql`insert into benchmark_months (month) values ('2027-13')`).rejects.toThrow(
      /check constraint/,
    );
  });
});
