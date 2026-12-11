/**
 * Anonymous visitor identity for press limits and pull logging (D-press-03). The raw cookie id
 * and IP never reach the database: both are hashed with a daily-rotating salt (visitorHash).
 */
import { visitorHash } from '@1press/taste/press/limits';
import { cookies, headers } from 'next/headers';
import { randomBytes } from 'node:crypto';

export const VISITOR_COOKIE = 'op_vid';
const DEV_SECRET = 'dev-only-press-hash-secret';

export function hashSecret(): string {
  const secret = process.env.PRESS_HASH_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') throw new Error('PRESS_HASH_SECRET is not set');
  return DEV_SECRET;
}

export interface Visitor {
  /** Hashed cookie id, or null when the visitor has no cookie yet (read-only callers). */
  cookieHash: string | null;
  ipHash: string;
}

async function clientIp(): Promise<string> {
  const h = await headers();
  const fwd = h.get('x-forwarded-for')?.split(',')[0]?.trim();
  return fwd || h.get('x-real-ip') || 'unknown';
}

/**
 * Read the visitor. With `create`, sets the httpOnly cookie when missing; only Route Handlers and
 * Server Functions may pass it, since pages cannot set cookies.
 */
export async function getVisitor(opts: { create?: boolean } = {}): Promise<Visitor> {
  const jar = await cookies();
  let vid = jar.get(VISITOR_COOKIE)?.value ?? null;
  if (vid && !/^[a-f0-9]{32}$/.test(vid)) vid = null;
  if (!vid && opts.create) {
    vid = randomBytes(16).toString('hex');
    jar.set(VISITOR_COOKIE, vid, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  const secret = hashSecret();
  return {
    cookieHash: vid ? visitorHash('cookie', vid, secret) : null,
    ipHash: visitorHash('ip', await clientIp(), secret),
  };
}
