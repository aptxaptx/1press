/**
 * Opaque pair tokens for blind voting (P3-04). The browser never sees run ids, model names or
 * image paths before it votes: it gets a sealed token (AES-256-GCM) and fetches the two images
 * through it. Tokens expire after an hour.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { hashSecret } from '../press/visitor';

export interface PairClaims {
  /** Run shown on the left and on the right. */
  l: string;
  r: string;
  /** Month key. */
  m: string;
  /** Issued at, ms since epoch. */
  t: number;
}

const TTL_MS = 60 * 60 * 1000;

function key(): Buffer {
  return createHash('sha256').update(`benchmark-pair:${hashSecret()}`).digest();
}

export function sealPair(claims: Omit<PairClaims, 't'>, now = Date.now()): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([c.update(JSON.stringify({ ...claims, t: now }), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}

export function openPair(token: string, now = Date.now()): PairClaims | null {
  try {
    const raw = Buffer.from(token, 'base64url');
    if (raw.length < 29) return null;
    const d = createDecipheriv('aes-256-gcm', key(), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    const json = Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8');
    const claims = JSON.parse(json) as PairClaims;
    if (
      typeof claims.l !== 'string' ||
      typeof claims.r !== 'string' ||
      typeof claims.t !== 'number'
    )
      return null;
    if (now - claims.t > TTL_MS || claims.t - now > 60_000) return null;
    return claims;
  } catch {
    return null;
  }
}
