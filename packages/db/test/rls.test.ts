import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { anonClaims, as, userClaims, type Sql } from '../src/index';
import { freshDb } from './helpers';

describe('row-level security', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>;
  let sql: Sql;
  const ids: Record<string, string> = {};
  let appId = '';
  let screenId = '';
  let draftScreenId = '';

  beforeAll(async () => {
    ctx = await freshDb();
    sql = ctx.sql;
    for (const who of ['member', 'other', 'creator', 'curator', 'admin']) {
      const [u] = await sql<
        { id: string }[]
      >`insert into auth.users (email) values (${who + '@test.dev'}) returning id`;
      ids[who] = u!.id;
    }
    await sql`update profiles set role = 'creator' where id = ${ids.creator!}`;
    await sql`update profiles set role = 'curator' where id = ${ids.curator!}`;
    await sql`update profiles set role = 'admin' where id = ${ids.admin!}`;
    const [app] = await sql<
      { id: string }[]
    >`insert into apps (slug, name, url, credit_name, credit_url) values ('a', 'A', 'https://a.dev', 'A', 'https://a.dev') returning id`;
    appId = app!.id;
    const [s1] = await sql<
      { id: string }[]
    >`insert into screens (app_id, image_url, width, height, status) values (${appId}, '/x.webp', 10, 10, 'published') returning id`;
    const [s2] = await sql<
      { id: string }[]
    >`insert into screens (app_id, image_url, width, height, status) values (${appId}, '/y.webp', 10, 10, 'draft') returning id`;
    screenId = s1!.id;
    draftScreenId = s2!.id;
  });
  afterAll(async () => ctx.drop());

  const u = (who: string) => userClaims(ids[who]!);

  it('enables RLS on every public table', async () => {
    const rows = await sql<{ relname: string }[]>`
      select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`;
    expect(rows.map((r) => r.relname)).toEqual([]);
  });

  it('every table except _migrations has at least one policy', async () => {
    const rows = await sql<{ tablename: string }[]>`
      select t.tablename from pg_tables t where t.schemaname = 'public' and t.tablename <> '_migrations'
      and not exists (select 1 from pg_policies p where p.tablename = t.tablename)`;
    expect(rows.map((r) => r.tablename)).toEqual([]);
  });

  it('no table with a publish state is anon-readable without a gate', async () => {
    // Tables with status, visibility or public columns must gate anon reads on them (or on
    // ownership/staff helpers, which are false for anon). Allow-list: public metadata only.
    const ALLOW = new Set(['benchmark_months']);
    const rows = await sql<{ tablename: string; qual: string }[]>`
      select p.tablename, coalesce(p.qual, 'true') as qual from pg_policies p
      where p.schemaname = 'public' and p.cmd in ('SELECT', 'ALL')
        and p.roles && array['anon', 'public']::name[]
        and exists (select 1 from information_schema.columns c where c.table_schema = 'public'
          and c.table_name = p.tablename and c.column_name in ('status', 'visibility', 'public'))`;
    const gate = /\b(status|visibility|public)\b|auth\.uid\(\)|is_curator\(\)|is_admin\(\)/;
    const open = rows.filter((r) => !ALLOW.has(r.tablename) && !gate.test(r.qual));
    expect(open).toEqual([]);
  });

  it('visitors read published screens only', async () => {
    const rows = await as(anonClaims, (tx) => tx<{ id: string }[]>`select id from screens`, sql);
    expect(rows.map((r) => r.id)).toEqual([screenId]);
  });

  it('curators read drafts', async () => {
    const rows = await as(
      u('curator'),
      (tx) => tx<{ id: string }[]>`select id from screens order by id`,
      sql,
    );
    expect(rows.map((r) => r.id).sort()).toEqual([screenId, draftScreenId].sort());
  });

  it('visitors cannot write library rows', async () => {
    await expect(
      as(
        anonClaims,
        (tx) =>
          tx`insert into apps (slug, name, url, credit_name, credit_url) values ('b','B','u','c','u')`,
        sql,
      ),
    ).rejects.toThrow();
  });

  it('members cannot approve; curators can', async () => {
    const res = await as(
      u('member'),
      (tx) => tx`update screens set status = 'published' where id = ${draftScreenId} returning id`,
      sql,
    );
    expect(res.length).toBe(0);
    const ok = await as(
      u('curator'),
      (tx) => tx`update screens set status = 'published' where id = ${draftScreenId} returning id`,
      sql,
    );
    expect(ok.length).toBe(1);
    await sql`update screens set status = 'draft' where id = ${draftScreenId}`;
  });

  it('members write only their own saves', async () => {
    await as(
      u('member'),
      (tx) =>
        tx`insert into saves (user_id, item_type, item_id) values (${ids.member!}, 'screen', ${screenId})`,
      sql,
    );
    await expect(
      as(
        u('member'),
        (tx) =>
          tx`insert into saves (user_id, item_type, item_id) values (${ids.other!}, 'screen', ${screenId})`,
        sql,
      ),
    ).rejects.toThrow();
    const otherSees = await as(u('other'), (tx) => tx`select * from saves`, sql);
    expect(otherSees.length).toBe(0);
  });

  it('only admins change roles', async () => {
    await expect(
      as(
        u('member'),
        (tx) => tx`update profiles set role = 'admin' where id = ${ids.member!}`,
        sql,
      ),
    ).rejects.toThrow(/only admins/);
    await expect(
      as(
        u('curator'),
        (tx) => tx`update profiles set role = 'admin' where id = ${ids.curator!}`,
        sql,
      ),
    ).rejects.toThrow(/only admins/);
    const ok = await as(
      u('admin'),
      (tx) => tx`update profiles set role = 'creator' where id = ${ids.other!} returning role`,
      sql,
    );
    expect(ok[0]?.role).toBe('creator');
    await sql`update profiles set role = 'member' where id = ${ids.other!}`;
  });

  it('members can update their own profile but not others', async () => {
    const own = await as(
      u('member'),
      (tx) => tx`update profiles set bio = 'hi' where id = ${ids.member!} returning id`,
      sql,
    );
    expect(own.length).toBe(1);
    const other = await as(
      u('member'),
      (tx) => tx`update profiles set bio = 'x' where id = ${ids.other!} returning id`,
      sql,
    );
    expect(other.length).toBe(0);
  });

  it('anyone logs a pull, nobody but admins reads raw pulls, aggregates are public', async () => {
    await as(
      anonClaims,
      (tx) =>
        tx`insert into pulls (item_type, item_id, source) values ('screen', ${screenId}, 'copy')`,
      sql,
    );
    const raw = await as(u('member'), (tx) => tx`select * from pulls`, sql);
    expect(raw.length).toBe(0);
    const admin = await as(u('admin'), (tx) => tx`select * from pulls`, sql);
    expect(admin.length).toBe(1);
    const stats = await as(
      anonClaims,
      (tx) => tx<{ pulls: string }[]>`select pulls from item_stats where item_id = ${screenId}`,
      sql,
    );
    expect(Number(stats[0]?.pulls)).toBe(1);
  });

  it('members submit; only curators review submissions', async () => {
    const [s] = await as(
      u('member'),
      (tx) =>
        tx<
          { id: string }[]
        >`insert into submissions (user_id, url) values (${ids.member!}, 'https://x.dev') returning id`,
      sql,
    );
    const mine = await as(
      u('member'),
      (tx) => tx`update submissions set status = 'approved' where id = ${s!.id} returning id`,
      sql,
    );
    expect(mine.length).toBe(0);
    const other = await as(u('other'), (tx) => tx`select * from submissions`, sql);
    expect(other.length).toBe(0);
    const cur = await as(
      u('curator'),
      (tx) => tx`update submissions set status = 'approved' where id = ${s!.id} returning id`,
      sql,
    );
    expect(cur.length).toBe(1);
  });

  it('api keys are private to their owner', async () => {
    await as(
      u('member'),
      (tx) =>
        tx`insert into api_keys (user_id, name, prefix, secret_hash) values (${ids.member!}, 'k', 'abc12345', 'h')`,
      sql,
    );
    expect((await as(u('other'), (tx) => tx`select * from api_keys`, sql)).length).toBe(0);
    expect((await as(u('member'), (tx) => tx`select * from api_keys`, sql)).length).toBe(1);
  });

  it('creators draft patterns but cannot publish them', async () => {
    await expect(
      as(
        u('creator'),
        (tx) =>
          tx`insert into patterns (slug, screen_id, creator_id, title, prompt, status) values ('p1', ${screenId}, ${ids.creator!}, 'P', 'x', 'published')`,
        sql,
      ),
    ).rejects.toThrow();
    await as(
      u('creator'),
      (tx) =>
        tx`insert into patterns (slug, screen_id, creator_id, title, prompt, status) values ('p2', ${screenId}, ${ids.creator!}, 'P', 'x', 'review')`,
      sql,
    );
    expect((await as(anonClaims, (tx) => tx`select * from patterns`, sql)).length).toBe(0);
    await expect(
      as(
        u('member'),
        (tx) =>
          tx`insert into patterns (slug, screen_id, creator_id, title, prompt) values ('p3', ${screenId}, ${ids.member!}, 'P', 'x')`,
        sql,
      ),
    ).rejects.toThrow();
  });

  it('private collections are private', async () => {
    await as(
      u('member'),
      (tx) => tx`insert into collections (owner_id, title) values (${ids.member!}, 'secret')`,
      sql,
    );
    await as(
      u('member'),
      (tx) =>
        tx`insert into collections (owner_id, title, visibility) values (${ids.member!}, 'open', 'public')`,
      sql,
    );
    const seen = await as(
      u('other'),
      (tx) => tx<{ title: string }[]>`select title from collections`,
      sql,
    );
    expect(seen.map((r) => r.title)).toEqual(['open']);
  });
});
