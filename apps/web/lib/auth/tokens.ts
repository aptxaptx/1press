/**
 * Pure signing helpers for auth (P1-30). No Next or database imports, so they are unit-tested
 * directly (test/auth.test.ts).
 *
 * Session cookie: `<uid>.<exp>.<mac>`; mac = HMAC-SHA256(secret, "s:<uid>.<exp>").
 * Mock magic link token: `<email b64url>.<exp>.<mac>`; mac = HMAC-SHA256(secret, "m:<email>.<exp>").
 * The prefixes keep one kind of token from ever verifying as the other.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const SESSION_DAYS = 30;
export const MAGIC_LINK_MINUTES = 15;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mac(secret: string, payload: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

function sameMac(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function nowSeconds(now: number): number {
  return Math.floor(now / 1000);
}

export function signSessionValue(
  secret: string,
  userId: string,
  now = Date.now(),
  days = SESSION_DAYS,
): string {
  const exp = nowSeconds(now) + days * 86_400;
  return `${userId}.${exp}.${mac(secret, `s:${userId}.${exp}`)}`;
}

/** The user id in a valid, unexpired session value, else null. */
export function verifySessionValue(
  secret: string,
  value: string | undefined,
  now = Date.now(),
): string | null {
  if (!value) return null;
  const [id, exp, sig] = value.split('.');
  if (!id || !exp || !sig || !UUID.test(id) || !/^\d+$/.test(exp)) return null;
  if (Number(exp) <= nowSeconds(now)) return null;
  return sameMac(sig, mac(secret, `s:${id}.${exp}`)) ? id : null;
}

export function normalizeEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254 ? email : null;
}

export function signMagicToken(
  secret: string,
  email: string,
  now = Date.now(),
  minutes = MAGIC_LINK_MINUTES,
): string {
  const exp = nowSeconds(now) + minutes * 60;
  const e = Buffer.from(email).toString('base64url');
  return `${e}.${exp}.${mac(secret, `m:${email}.${exp}`)}`;
}

/** The email in a valid, unexpired mock magic link token, else null. */
export function verifyMagicToken(
  secret: string,
  token: string | undefined | null,
  now = Date.now(),
): string | null {
  if (!token) return null;
  const [e, exp, sig] = token.split('.');
  if (!e || !exp || !sig || !/^\d+$/.test(exp)) return null;
  if (Number(exp) <= nowSeconds(now)) return null;
  const email = normalizeEmail(Buffer.from(e, 'base64url').toString('utf8'));
  if (!email) return null;
  return sameMac(sig, mac(secret, `m:${email}.${exp}`)) ? email : null;
}

/** Only same-site relative paths survive as a post-sign-in destination. */
export function safeNext(next: string | null | undefined, fallback = '/me'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\'))
    return fallback;
  return next;
}

/* API keys, byte-for-byte compatible with services/mcp/src/auth.rs. */

export const KEY_PREFIX = '1p_';

/** SHA-256 of `pepper:secret`, hex. Mirrors `hash_secret` in the Rust service. */
export function hashSecret(pepper: string, secret: string): string {
  return createHash('sha256').update(`${pepper}:${secret}`).digest('hex');
}

export interface NewApiKey {
  /** Shown to the member once, never stored. */
  full: string;
  prefix: string;
  hash: string;
}

/** Format `1p_<8 alnum prefix>_<secret>`, like `new_api_key` in the Rust service. */
export function newApiKey(pepper: string): NewApiKey {
  let prefix = '';
  while (prefix.length < 8) prefix += randomBytes(12).toString('base64url').replace(/[-_]/g, '');
  prefix = prefix.slice(0, 8);
  const secret = randomBytes(24).toString('base64url');
  return { full: `${KEY_PREFIX}${prefix}_${secret}`, prefix, hash: hashSecret(pepper, secret) };
}

/* PKCE for Supabase OAuth (Google, GitHub). */

export function pkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}
