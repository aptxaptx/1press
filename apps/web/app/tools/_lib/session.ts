import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

/**
 * Lane-local session stub (docs/lanes/tools.md). Main owns auth (P1-30). Until its viewer helper
 * lands, read the same signed dev cookie the community lane uses so a dev sign-in works for both.
 * Swap `currentUserId` for main's helper at merge time.
 */
const COOKIE = 'op_lane_session';

function secret(): string {
  return process.env.ONEPRESS_SESSION_SECRET || 'dev-only-community-lane-secret';
}

export async function currentUserId(): Promise<string | null> {
  if (process.env.NODE_ENV === 'production' && process.env.ONEPRESS_ALLOW_MOCK_AUTH !== '1')
    return null;
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value) return null;
  const [id, mac] = value.split('.');
  if (!id || !mac) return null;
  const want = createHmac('sha256', secret()).update(id).digest('base64url');
  const a = Buffer.from(mac);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b) ? id : null;
}
