import postgres from 'postgres';
import { createDb, LOCAL_DATABASE_URL, type Sql } from '../src/index';
import { migrate } from '../src/migrate';

const ADMIN_URL = (process.env.TEST_DATABASE_ADMIN_URL || LOCAL_DATABASE_URL).replace(
  /\/[^/]+$/,
  '/postgres',
);

/** Fresh, migrated database for one test file. */
export async function freshDb(): Promise<{ sql: Sql; url: string; drop: () => Promise<void> }> {
  const name = `onepress_test_${process.pid}_${Math.random().toString(36).slice(2, 8)}`;
  const admin = postgres(ADMIN_URL, { max: 1, onnotice: () => undefined });
  await admin.unsafe(`create database ${name}`);
  const url = ADMIN_URL.replace(/\/postgres$/, `/${name}`);
  await migrate(url);
  const sql = createDb(url, 4);
  return {
    sql,
    url,
    drop: async () => {
      await sql.end();
      await admin.unsafe(`drop database if exists ${name} with (force)`);
      await admin.end();
    },
  };
}
