import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from '../src/index';
import { migrate } from '../src/migrate';
import { freshDb } from './helpers';

const TABLES = [
  'profiles',
  'creator_applications',
  'apps',
  'app_versions',
  'screens',
  'flows',
  'element_crops',
  'patterns',
  'systems',
  'system_versions',
  'brands',
  'presses',
  'checks',
  'pulls',
  'saves',
  'votes',
  'follows',
  'collections',
  'collection_items',
  'comments',
  'reports',
  'submissions',
  'taxonomy',
  'lessons',
  'lesson_progress',
  'drills',
  'drill_answers',
  'weekly_issues',
  'benchmark_runs',
  'benchmark_votes',
  'explorer_jobs',
  'search_queries',
  'api_keys',
  'oauth_clients',
  'oauth_tokens',
  'notifications',
  'tool_saves',
  'takedown_requests',
];

describe('schema', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>;
  let sql: Sql;
  beforeAll(async () => {
    ctx = await freshDb();
    sql = ctx.sql;
  });
  afterAll(async () => ctx.drop());

  it('creates every table from section 29', async () => {
    const rows = await sql<
      { tablename: string }[]
    >`select tablename from pg_tables where schemaname = 'public'`;
    const names = new Set(rows.map((r) => r.tablename));
    for (const t of TABLES) expect(names, t).toContain(t);
  });

  it('has created_at and updated_at on every table', async () => {
    const rows = await sql<{ table_name: string; cols: string[] }[]>`
      select table_name, array_agg(column_name::text) as cols from information_schema.columns
      where table_schema = 'public' and table_name in (select tablename from pg_tables where schemaname = 'public' and tablename <> '_migrations')
      group by table_name`;
    for (const r of rows) {
      expect(r.cols, r.table_name).toContain('created_at');
      expect(r.cols, r.table_name).toContain('updated_at');
    }
  });

  it('has vector and full-text indexes on screens', async () => {
    const rows = await sql<
      { indexdef: string }[]
    >`select indexdef from pg_indexes where tablename = 'screens'`;
    const defs = rows.map((r) => r.indexdef).join('\n');
    expect(defs).toMatch(/hnsw \(text_embedding/);
    expect(defs).toMatch(/hnsw \(image_embedding/);
    expect(defs).toMatch(/gin \(search\)/);
  });

  it('is idempotent', async () => {
    expect(await migrate(ctx.url)).toEqual([]);
  });

  it('touches updated_at on update', async () => {
    const [app] = await sql<{ id: string; updated_at: Date }[]>`
      insert into apps (slug, name, url, credit_name, credit_url) values ('t', 'T', 'https://t.dev', 'T', 'https://t.dev')
      returning id, updated_at`;
    await new Promise((r) => setTimeout(r, 20));
    const [after] = await sql<
      { updated_at: Date }[]
    >`update apps set name = 'T2' where id = ${app!.id} returning updated_at`;
    expect(after!.updated_at.getTime()).toBeGreaterThan(app!.updated_at.getTime());
  });
});
