import type { Sql } from '@1press/db';
import { claimDomain, type TxtResolver } from '@1press/community';

export type ClaimType = 'app' | 'pattern';

export interface ClaimTarget {
  type: ClaimType;
  id: string;
  name: string;
  url: string;
  domain: string | null;
  claimable: boolean;
  /** Why it cannot be claimed here, when it cannot. */
  blocked?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The app or pattern being claimed, read with the viewer's RLS (published work only). */
export async function claimTarget(
  sql: Sql,
  type: string,
  idOrSlug: string,
): Promise<ClaimTarget | null> {
  if (type !== 'app' && type !== 'pattern') return null;
  const byId = UUID.test(idOrSlug);
  const rows =
    type === 'app'
      ? await sql<
          {
            id: string;
            name: string;
            url: string;
            credit_url: string | null;
            category: string | null;
            claimed: boolean;
            creator: boolean;
          }[]
        >`
          select id, name, url, credit_url, category, claimed_by is not null as claimed, false as creator from apps
          where status = 'published' and ${byId ? sql`id = ${idOrSlug}` : sql`slug = ${idOrSlug}`}`
      : await sql<
          {
            id: string;
            name: string;
            url: string;
            credit_url: string | null;
            category: string | null;
            claimed: boolean;
            creator: boolean;
          }[]
        >`
          select p.id, p.title as name, a.url, a.credit_url, a.category, a.claimed_by is not null as claimed,
            p.creator_id is not null as creator
          from patterns p join screens s on s.id = p.screen_id join apps a on a.id = s.app_id
          where p.status = 'published' and ${byId ? sql`p.id = ${idOrSlug}` : sql`p.slug = ${idOrSlug}`}`;
  const r = rows[0];
  if (!r) return null;
  const domain = claimDomain(r.url, r.credit_url);
  const blocked =
    r.category === 'studio' || r.creator
      ? 'This work is already credited to a creator.'
      : r.claimed
        ? 'This work is already claimed. Use the credit dispute process if that is wrong.'
        : !domain
          ? 'This work has no public domain to verify.'
          : undefined;
  return {
    type,
    id: r.id,
    name: r.name,
    url: r.url,
    domain,
    claimable: !blocked,
    ...(blocked ? { blocked } : {}),
  };
}

export interface ClaimRow {
  id: string;
  itemType: ClaimType;
  itemId: string;
  itemName: string | null;
  domain: string;
  method: 'dns' | 'email';
  token: string;
  status: 'pending' | 'verified' | 'approved' | 'rejected';
  reason: string | null;
  createdAt: Date;
  verifiedAt: Date | null;
  handle: string | null;
  name: string | null;
}

const CLAIM_COLUMNS = (sql: Sql) => sql`
  c.id, c.item_type as "itemType", c.item_id as "itemId",
  coalesce((select name from apps where id = c.item_id), (select title from patterns where id = c.item_id)) as "itemName",
  c.domain, c.method, c.token, c.status, c.reason, c.created_at as "createdAt", c.verified_at as "verifiedAt",
  p.handle, coalesce(p.name, p.handle) as name`;

export function myClaims(sql: Sql, userId: string): Promise<ClaimRow[]> {
  return sql<
    ClaimRow[]
  >`select ${CLAIM_COLUMNS(sql)} from claims c join profiles p on p.id = c.user_id
    where c.user_id = ${userId} order by c.created_at desc limit 50`;
}

/** Open claims for curators: verified first (ready to approve), then pending. */
export function claimQueue(sql: Sql): Promise<ClaimRow[]> {
  return sql<
    ClaimRow[]
  >`select ${CLAIM_COLUMNS(sql)} from claims c join profiles p on p.id = c.user_id
    where c.status in ('pending', 'verified')
    order by (c.status = 'verified') desc, c.created_at limit 100`;
}

/**
 * DNS resolver for claim proofs. ONEPRESS_MOCK_DNS (development only) is a JSON map of
 * domain to TXT strings, e.g. {"example.com": ["1press-verify=..."]}; otherwise node:dns.
 */
export function claimResolver(): TxtResolver | undefined {
  const mock = process.env.ONEPRESS_MOCK_DNS;
  if (!mock || process.env.NODE_ENV === 'production') return undefined;
  let map: Record<string, string[]> = {};
  try {
    map = JSON.parse(mock) as Record<string, string[]>;
  } catch {
    map = {};
  }
  return async (name) => {
    const rows = map[name];
    if (!rows) throw Object.assign(new Error('not found'), { code: 'ENOTFOUND' });
    return rows.map((r) => [r]);
  };
}
