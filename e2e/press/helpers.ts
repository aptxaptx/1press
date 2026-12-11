import { createDb, type Sql } from '@1press/db';

export const FIXTURE = process.env.PRESS_FIXTURE_URL || 'http://127.0.0.1:4599/';
export const DB_URL = process.env.DATABASE_URL || 'postgres://postgres@127.0.0.1:54322/onepress';

let sql: Sql | null = null;
export function db(): Sql {
  sql ??= createDb(DB_URL, 2);
  return sql;
}

/** Forget today's presses from this machine so the 3-a-day limit and cache start clean. */
export async function resetPresses(): Promise<void> {
  const s = db();
  await s`delete from public.pulls where item_type = 'press'`.catch(() => undefined);
  await s`delete from public.presses`;
}

export async function closeDb(): Promise<void> {
  await sql?.end();
  sql = null;
}

/** Width and height from a PNG header. */
export function pngSize(buf: Buffer): { width: number; height: number } {
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}
