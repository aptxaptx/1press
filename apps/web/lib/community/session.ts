import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { db } from '@1press/db';

/**
 * Lane-local session stub (docs/lanes/community.md). Main owns auth (P1-30); until it lands, a
 * signed dev cookie names the signed-in profile. Swap `currentUser` to main's helper when it exists.
 */
export const DEV_COOKIE = 'op_lane_session';

export interface SessionUser {
  id: string;
  email: string | null;
  handle: string | null;
  name: string | null;
  role: 'member' | 'creator' | 'curator' | 'admin';
}

function secret(): string {
  return process.env.ONEPRESS_SESSION_SECRET || 'dev-only-community-lane-secret';
}

export function signSession(userId: string): string {
  const mac = createHmac('sha256', secret()).update(userId).digest('base64url');
  return `${userId}.${mac}`;
}

export function verifySession(value: string | undefined): string | null {
  if (!value) return null;
  const [id, mac] = value.split('.');
  if (!id || !mac) return null;
  const want = createHmac('sha256', secret()).update(id).digest('base64url');
  const a = Buffer.from(mac);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b) ? id : null;
}

export function mockAuthAllowed(): boolean {
  return process.env.NODE_ENV !== 'production' || process.env.ONEPRESS_ALLOW_MOCK_AUTH === '1';
}

export async function currentUser(): Promise<SessionUser | null> {
  if (!mockAuthAllowed()) return null;
  const id = verifySession((await cookies()).get(DEV_COOKIE)?.value);
  if (!id) return null;
  const rows = await db()<SessionUser[]>`
    select p.id, u.email, p.handle, p.name, p.role
    from profiles p left join auth.users u on u.id = p.id where p.id = ${id}`;
  return rows[0] ?? null;
}

export async function requireUser(next = '/'): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) {
    const { redirect } = await import('next/navigation');
    redirect(`/signin?next=${encodeURIComponent(next)}`);
  }
  return user as SessionUser;
}

export function isCurator(user: SessionUser | null): boolean {
  return user?.role === 'curator' || user?.role === 'admin';
}

export function isCreator(user: SessionUser | null): boolean {
  return user?.role === 'creator' || isCurator(user);
}
