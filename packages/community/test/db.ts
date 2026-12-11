import postgres from 'postgres';
import { anonClaims, as, createDb, LOCAL_DATABASE_URL, userClaims, type Sql } from '@1press/db';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const DB_DIR = join(import.meta.dirname, '..', '..', 'db');

/** Same steps as @1press/db migrate(): shim, then every migration in name order. */
async function migrate(url: string) {
  const sql = postgres(url, { max: 1, onnotice: () => undefined });
  try {
    await sql.unsafe(readFileSync(join(DB_DIR, 'local', 'supabase_shim.sql'), 'utf8'));
    const files = readdirSync(join(DB_DIR, 'migrations'))
      .filter((f) => f.endsWith('.sql'))
      .sort();
    for (const f of files)
      await sql.begin((tx) => tx.unsafe(readFileSync(join(DB_DIR, 'migrations', f), 'utf8')));
  } finally {
    await sql.end();
  }
}

const ADMIN_URL = (process.env.TEST_DATABASE_ADMIN_URL || LOCAL_DATABASE_URL).replace(
  /\/[^/]+$/,
  '/postgres',
);

/** Fresh, migrated database for one test file, plus helpers to create users by role. */
export async function freshDb() {
  const name = `onepress_community_${process.pid}_${Math.random().toString(36).slice(2, 8)}`;
  const admin = postgres(ADMIN_URL, { max: 1, onnotice: () => undefined });
  await admin.unsafe(`create database ${name}`);
  const url = ADMIN_URL.replace(/\/postgres$/, `/${name}`);
  await migrate(url);
  const sql: Sql = createDb(url, 4);
  const user = async (
    handle: string,
    role: 'member' | 'creator' | 'curator' | 'admin' = 'member',
  ) => {
    const [u] = await sql<
      { id: string }[]
    >`insert into auth.users (email) values (${handle + '@test.dev'}) returning id`;
    await sql`update profiles set handle = ${handle}, role = ${role} where id = ${u!.id}`;
    return u!.id;
  };
  const asUser = <T>(id: string, fn: (tx: Sql) => Promise<T>) => as(userClaims(id), fn, sql);
  const asAnon = <T>(fn: (tx: Sql) => Promise<T>) => as(anonClaims, fn, sql);
  return {
    sql,
    url,
    user,
    asUser,
    asAnon,
    drop: async () => {
      await sql.end();
      await admin.unsafe(`drop database if exists ${name} with (force)`);
      await admin.end();
    },
  };
}
export type TestDb = Awaited<ReturnType<typeof freshDb>>;
