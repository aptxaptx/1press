import { createHash } from 'node:crypto';
import { as, anonClaims, userClaims, type Sql } from '@1press/db';

/** Pull logging (section 2 north star, section 27): one row per copy, MCP call, API call or export. */
export const PULL_ITEM_TYPES = [
  'screen',
  'pattern',
  'system',
  'flow',
  'press',
  'principle',
] as const;
export const PULL_SOURCES = ['copy', 'mcp', 'api', 'export', 'ai_app'] as const;
export const PULL_CLIENTS = [
  'claude-code',
  'cursor',
  'lovable',
  'v0',
  'bolt',
  'replit',
  'web',
] as const;

export type PullItemType = (typeof PULL_ITEM_TYPES)[number];
export type PullSource = (typeof PULL_SOURCES)[number];

export interface PullInput {
  itemType: PullItemType;
  itemId: string;
  source: PullSource;
  client: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Validate an untrusted body; null when it is not a pull the web can log. */
export function parsePull(body: unknown): PullInput | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const itemType = b.itemType;
  const itemId = b.itemId;
  const source = b.source ?? 'copy';
  const client = b.client ?? null;
  if (typeof itemType !== 'string' || !(PULL_ITEM_TYPES as readonly string[]).includes(itemType))
    return null;
  if (typeof itemId !== 'string' || !UUID.test(itemId)) return null;
  // The website logs copies and exports; MCP and API pulls are logged by the Rust service.
  if (source !== 'copy' && source !== 'export') return null;
  if (
    client !== null &&
    (typeof client !== 'string' || !(PULL_CLIENTS as readonly string[]).includes(client))
  )
    return null;
  return { itemType: itemType as PullItemType, itemId: itemId.toLowerCase(), source, client };
}

/** Daily, salted visitor hash: counts unique anonymous pullers without storing IPs. */
export function visitorHash(ip: string, ua: string, day: string, salt: string): string {
  return createHash('sha256').update(`${salt}|${day}|${ip}|${ua}`).digest('hex').slice(0, 32);
}

const CREATOR_QUERY: Record<
  PullItemType,
  ((sql: Sql, id: string) => Promise<{ creator_id: string | null }[]>) | null
> = {
  pattern: (sql, id) =>
    sql`select creator_id from patterns where id = ${id} and status = 'published'`,
  screen: (sql, id) =>
    sql`select null::uuid as creator_id from screens where id = ${id} and status = 'published'`,
  flow: (sql, id) =>
    sql`select null::uuid as creator_id from flows where id = ${id} and status = 'published'`,
  system: (sql, id) => sql`select creator_id from systems where id = ${id}`,
  press: null,
  principle: null,
};

/**
 * Write one pulls row as the visitor (RLS: anonymous rows or the member's own). Returns the new
 * total for the item, or null when the item does not exist or is not public.
 */
export async function logPull(
  input: PullInput,
  who: { userId: string | null; visitor: string | null },
  sql?: Sql,
): Promise<number | null> {
  const claims = who.userId ? userClaims(who.userId) : anonClaims;
  return as(
    claims,
    async (tx) => {
      const find = CREATOR_QUERY[input.itemType];
      if (!find) return null;
      const [item] = await find(tx, input.itemId);
      if (!item) return null;
      await tx`insert into pulls (item_type, item_id, creator_id, user_id, visitor_hash, source, client)
        values (${input.itemType}, ${input.itemId}, ${item.creator_id}, ${who.userId}, ${who.userId ? null : who.visitor},
          ${input.source}, ${input.client})`;
      const [row] = await tx<{ pulls: number }[]>`
        select coalesce(pulls, 0)::int as pulls from item_stats where item_type = ${input.itemType} and item_id = ${input.itemId}`;
      return row?.pulls ?? 1;
    },
    sql,
  );
}
