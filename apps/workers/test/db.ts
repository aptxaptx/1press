import type { Sql } from '@1press/db';

/**
 * Fresh migrated database per test file. Loaded through a computed specifier so the workers
 * typecheck does not follow into packages/db/src/migrate.ts (see docs/lanes/requests.md).
 */
const helpers = '../../../packages/db/test/helpers';
export async function freshDb(): Promise<{ sql: Sql; url: string; drop: () => Promise<void> }> {
  const mod = (await import(/* @vite-ignore */ helpers)) as {
    freshDb: () => Promise<{ sql: Sql; url: string; drop: () => Promise<void> }>;
  };
  return mod.freshDb();
}
