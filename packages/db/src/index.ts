import postgres from 'postgres';

export type Sql = postgres.Sql<Record<string, unknown>>;
export type Role = 'visitor' | 'member' | 'creator' | 'curator' | 'admin';

/** Claims in the shape Supabase puts in request.jwt.claims. */
export interface Claims {
  sub?: string;
  role: 'anon' | 'authenticated' | 'service_role';
  email?: string;
}

export const LOCAL_DATABASE_URL = 'postgres://postgres@127.0.0.1:54322/onepress';

export function databaseUrl(): string {
  return process.env.DATABASE_URL || LOCAL_DATABASE_URL;
}

const globalForSql = globalThis as unknown as { __onepressSql?: Sql };

/** Shared connection pool. Runs as the owner role; use `as()` for RLS-scoped work. */
export function db(): Sql {
  if (!globalForSql.__onepressSql) {
    globalForSql.__onepressSql = postgres(databaseUrl(), {
      max: Number(process.env.DB_POOL_MAX ?? 10),
      idle_timeout: 20,
      onnotice: () => undefined,
      types: { bigint: postgres.BigInt },
    }) as unknown as Sql;
  }
  return globalForSql.__onepressSql;
}

export function createDb(url: string, max = 4): Sql {
  return postgres(url, { max, onnotice: () => undefined }) as unknown as Sql;
}

/**
 * Run `fn` inside a transaction with the given claims and database role, exactly as Supabase
 * PostgREST would, so row-level security applies.
 */
export async function as<T>(
  claims: Claims,
  fn: (sql: Sql) => Promise<T>,
  sql: Sql = db(),
): Promise<T> {
  return (await sql.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify(claims)}, true)`;
    await tx.unsafe(`set local role ${claims.role}`);
    return fn(tx as unknown as Sql);
  })) as T;
}

export const anonClaims: Claims = { role: 'anon' };
export function userClaims(id: string, email?: string): Claims {
  return { sub: id, role: 'authenticated', email };
}

export * from './types';
