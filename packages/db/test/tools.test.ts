import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { anonClaims, as, userClaims, type Sql } from '../src/index';
import { freshDb } from './helpers';

/** Tools lane (P8-10): tool_saves belong to their owner only. */
describe('tools lane: tool_saves RLS', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>;
  let sql: Sql;
  let member = '';
  let other = '';

  beforeAll(async () => {
    ctx = await freshDb();
    sql = ctx.sql;
    const mk = async (e: string) =>
      (await sql<{ id: string }[]>`insert into auth.users (email) values (${e}) returning id`)[0]!
        .id;
    member = await mk('tools-m@test.dev');
    other = await mk('tools-o@test.dev');
  });
  afterAll(async () => ctx.drop());

  it('a member saves and reads their own tool output', async () => {
    const rows = await as(
      userClaims(member),
      (tx) =>
        tx`insert into tool_saves (user_id, tool, name, data) values (${member}, 'color-palette', 'Brand', ${tx.json({ brand: '#5b45e0' })}) returning id`,
      sql,
    );
    expect(rows).toHaveLength(1);
    const mine = await as(userClaims(member), (tx) => tx`select tool, name from tool_saves`, sql);
    expect(mine).toEqual([{ tool: 'color-palette', name: 'Brand' }]);
  });

  it('another member cannot read or change them', async () => {
    const theirs = await as(userClaims(other), (tx) => tx`select id from tool_saves`, sql);
    expect(theirs).toHaveLength(0);
    const updated = await as(
      userClaims(other),
      (tx) => tx`update tool_saves set name = 'x' returning id`,
      sql,
    );
    expect(updated).toHaveLength(0);
  });

  it('nobody saves rows for someone else', async () => {
    await expect(
      as(
        userClaims(other),
        (tx) =>
          tx`insert into tool_saves (user_id, tool, name, data) values (${member}, 'type-scale', 'Spoof', '{}')`,
        sql,
      ),
    ).rejects.toThrow();
  });

  it('visitors see nothing and cannot save', async () => {
    expect(await as(anonClaims, (tx) => tx`select id from tool_saves`, sql)).toHaveLength(0);
    await expect(
      as(
        anonClaims,
        (tx) =>
          tx`insert into tool_saves (user_id, tool, name, data) values (${member}, 'type-scale', 'Anon', '{}')`,
        sql,
      ),
    ).rejects.toThrow();
  });
});
