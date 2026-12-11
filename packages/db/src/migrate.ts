import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { databaseUrl } from './index';

const here = dirname(fileURLToPath(import.meta.url));
export const MIGRATIONS_DIR = join(here, '..', 'migrations');
const SHIM = join(here, '..', 'local', 'supabase_shim.sql');

/** Apply the local Supabase shim (when needed) and every pending migration in order. */
export async function migrate(url = databaseUrl(), opts: { reset?: boolean; log?: boolean } = {}) {
  const sql = postgres(url, { max: 1, onnotice: () => undefined });
  try {
    if (opts.reset) {
      await sql.unsafe(
        'drop schema if exists public cascade; create schema public; drop schema if exists auth cascade;',
      );
    }
    const [row] = await sql<{ has_auth: boolean }[]>`
      select exists (select 1 from pg_namespace where nspname = 'auth') as has_auth`;
    const has_auth = row?.has_auth ?? false;
    const isSupabase = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) && has_auth;
    if (!isSupabase) await sql.unsafe(readFileSync(SHIM, 'utf8'));
    await sql`create table if not exists public._migrations (name text primary key, applied_at timestamptz not null default now())`;
    const done = new Set(
      (await sql<{ name: string }[]>`select name from public._migrations`).map((r) => r.name),
    );
    const files = readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    const applied: string[] = [];
    for (const f of files) {
      if (done.has(f)) continue;
      const body = readFileSync(join(MIGRATIONS_DIR, f), 'utf8');
      await sql.begin(async (tx) => {
        await tx.unsafe(body);
        await tx`insert into public._migrations (name) values (${f})`;
      });
      applied.push(f);
      if (opts.log) console.log(`applied ${f}`);
    }
    await sql.unsafe('alter table public._migrations enable row level security');
    return applied;
  } finally {
    await sql.end();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  migrate(databaseUrl(), { reset: process.argv.includes('--reset'), log: true })
    .then((a) =>
      console.log(a.length ? `migrations applied: ${a.length}` : 'migrations up to date'),
    )
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
