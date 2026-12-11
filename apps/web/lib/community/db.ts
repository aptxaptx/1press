import { anonClaims, as, userClaims, type Sql } from '@1press/db';
import type { SessionUser } from './session';

/** Run a query with the visitor's or member's claims so row-level security applies. */
export function asViewer<T>(user: SessionUser | null, fn: (sql: Sql) => Promise<T>): Promise<T> {
  return as(user ? userClaims(user.id, user.email ?? undefined) : anonClaims, fn);
}

/** Public reads as an anonymous visitor (cacheable, never sees drafts). */
export function asAnon<T>(fn: (sql: Sql) => Promise<T>): Promise<T> {
  return as(anonClaims, fn);
}

export function num(v: unknown): number {
  return typeof v === 'bigint' ? Number(v) : Number(v ?? 0);
}
