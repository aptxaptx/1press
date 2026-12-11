/**
 * The one session helper for the whole web app (P1-30). Lane stubs (lib/community/session.ts,
 * lib/press/viewer.ts, app/tools/_lib/session.ts) delegate here.
 *
 * Sign-in paths, both ending in the same signed, httpOnly `op_session` cookie:
 * - Supabase Auth (magic link, Google, GitHub) when NEXT_PUBLIC_SUPABASE_URL and
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY are set (lib/auth/supabase.ts).
 * - Otherwise a dev magic link mock: the link is logged and shown on the page, never emailed.
 *   Local development only — never on a published or production host.
 */
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { db } from '@1press/db';
import { signSessionValue, verifySessionValue, SESSION_DAYS } from './tokens';
import { createHmac, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'op_session';
/** Readable by the static header to swap "Sign in" for "Account". Carries no identity. */
export const HINT_COOKIE = 'op_signed_in';
const LEGACY_LANE_COOKIE = 'op_lane_session';
const LEGACY_DEV_UID_COOKIE = 'op_dev_uid';

export type MemberRole = 'member' | 'creator' | 'curator' | 'admin';

export interface SessionUser {
  id: string;
  email: string | null;
  handle: string | null;
  name: string | null;
  role: MemberRole;
}

const production = () => process.env.NODE_ENV === 'production';
/** Set by the Cursor Apps host wherever the app is published. */
const published = () => (process.env.CURSOR_APP_ID?.trim() ?? '') !== '';

export function supabaseConfigured(): boolean {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return !!(url && key);
}

/**
 * Dev magic-link / handle impersonation. Never on a published app or in production —
 * even if ONEPRESS_ALLOW_MOCK_AUTH=1 is set by mistake.
 */
export function mockAuthAllowed(): boolean {
  if (published() || production()) return false;
  if (supabaseConfigured()) return false;
  return true;
}

export function sessionSecret(): string | null {
  const s = process.env.ONEPRESS_SESSION_SECRET?.trim();
  if (s && s.length >= 16) return s;
  if (!production() && !published()) return 'dev-only-session-secret-not-secret';
  return null;
}

function legacyLaneId(value: string | undefined): string | null {
  if (!value) return null;
  const [id, mac] = value.split('.');
  if (!id || !mac) return null;
  const secret = process.env.ONEPRESS_SESSION_SECRET || 'dev-only-community-lane-secret';
  const want = createHmac('sha256', secret).update(id).digest('base64url');
  const a = Buffer.from(mac);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b) ? id : null;
}

/** User id from the session cookie; in development also the lanes' older dev cookies. */
export async function sessionUserId(): Promise<string | null> {
  const jar = await cookies();
  const secret = sessionSecret();
  const id = secret ? verifySessionValue(secret, jar.get(SESSION_COOKIE)?.value) : null;
  if (id) return id;
  if (production()) return null;
  const lane = legacyLaneId(jar.get(LEGACY_LANE_COOKIE)?.value);
  if (lane) return lane;
  const dev = jar.get(LEGACY_DEV_UID_COOKIE)?.value;
  return dev && /^[0-9a-f-]{36}$/i.test(dev) ? dev : null;
}

/** The signed-in member, or null. Cached per request. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const id = await sessionUserId();
  if (!id) return null;
  const rows = await db()<SessionUser[]>`
    select p.id, u.email, p.handle, p.name, p.role
    from public.profiles p left join auth.users u on u.id = p.id
    where p.id = ${id}`;
  return rows[0] ?? null;
});

/** The signed-in member; otherwise redirect to /signin and come back to `next` afterwards. */
export async function requireUser(next = '/me'): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent(next)}`);
  return user;
}

export function isCurator(user: Pick<SessionUser, 'role'> | null): boolean {
  return user?.role === 'curator' || user?.role === 'admin';
}

export function isCreator(user: Pick<SessionUser, 'role'> | null): boolean {
  return user?.role === 'creator' || isCurator(user);
}

export function isAdmin(user: Pick<SessionUser, 'role'> | null): boolean {
  return user?.role === 'admin';
}

const cookieBase = () => ({
  sameSite: 'lax' as const,
  secure: production(),
  path: '/',
  maxAge: SESSION_DAYS * 86_400,
});

/** Set the session cookies on a response-capable cookie store (route handler or action). */
export async function startSession(userId: string): Promise<void> {
  const secret = sessionSecret();
  if (!secret) throw new Error('ONEPRESS_SESSION_SECRET must be set (16+ chars) in production');
  const jar = await cookies();
  jar.set(SESSION_COOKIE, signSessionValue(secret, userId), { ...cookieBase(), httpOnly: true });
  jar.set(HINT_COOKIE, '1', { ...cookieBase(), httpOnly: false });
  jar.delete(LEGACY_LANE_COOKIE);
  jar.delete(LEGACY_DEV_UID_COOKIE);
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  for (const name of [SESSION_COOKIE, HINT_COOKIE, LEGACY_LANE_COOKIE, LEGACY_DEV_UID_COOKIE])
    jar.delete(name);
}

/**
 * Find or create the local auth user for an email (mock path only). The on_auth_user_created
 * trigger makes the profile and workspace rows.
 */
export async function ensureLocalUser(email: string): Promise<string> {
  const rows = await db()<{ id: string }[]>`
    insert into auth.users (email) values (${email})
    on conflict (email) do update set email = excluded.email
    returning id`;
  return rows[0]!.id;
}
