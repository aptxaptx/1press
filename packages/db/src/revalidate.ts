/**
 * Signed revalidation requests from workers to the web app (P5-09). The signature is
 * HMAC-SHA256(secret, "<unix seconds>.<body>") in hex; requests older than 5 minutes are refused,
 * so a captured request cannot be replayed later.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export const REVALIDATE_MAX_AGE_S = 300;

export interface RevalidateBody {
  apps?: string[];
  patterns?: string[];
  screens?: string[];
  paths?: string[];
}

export function signRevalidate(secret: string, body: string, ts: number): string {
  return createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');
}

export function verifyRevalidate(
  secret: string,
  body: string,
  ts: string | null,
  sig: string | null,
  now = Date.now(),
): boolean {
  if (!secret || !ts || !sig || !/^\d{9,11}$/.test(ts) || !/^[0-9a-f]{64}$/.test(sig)) return false;
  if (Math.abs(now / 1000 - Number(ts)) > REVALIDATE_MAX_AGE_S) return false;
  const want = Buffer.from(signRevalidate(secret, body, Number(ts)), 'hex');
  const got = Buffer.from(sig, 'hex');
  return want.length === got.length && timingSafeEqual(want, got);
}

/**
 * Tell the web app what changed. Never throws: a missed revalidation only delays the update until
 * the pages' hourly revalidation. No-op without REVALIDATE_URL and REVALIDATE_SECRET.
 */
export async function notifyRevalidate(
  body: RevalidateBody,
  env: Record<string, string | undefined> = process.env,
): Promise<boolean> {
  const url = env.REVALIDATE_URL;
  const secret = env.REVALIDATE_SECRET;
  if (!url || !secret) return false;
  const text = JSON.stringify(body);
  const ts = Math.floor(Date.now() / 1000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-1press-timestamp': String(ts),
        'x-1press-signature': signRevalidate(secret, text, ts),
      },
      body: text,
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
