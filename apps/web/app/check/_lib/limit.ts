import { createHash } from 'node:crypto';
import { headers } from 'next/headers';

/**
 * Small in-memory rate limit for URL checks and shares (CLAUDE.md section 32). Per process, so it
 * is a speed bump, not a wall; the shared limiter from main replaces it when it lands.
 */
const buckets = new Map<string, number[]>();

export async function visitorKey(): Promise<string> {
  const h = await headers();
  const ip =
    (h.get('x-forwarded-for') ?? '').split(',')[0]?.trim() || h.get('x-real-ip') || 'local';
  return createHash('sha256').update(ip).digest('hex').slice(0, 24);
}

/** True when the visitor is under `max` calls of `kind` in the last `windowMs`. Records the call. */
export async function allow(kind: string, max: number, windowMs: number): Promise<boolean> {
  const key = `${kind}:${await visitorKey()}`;
  const now = Date.now();
  const recent = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    buckets.set(key, recent);
    return false;
  }
  recent.push(now);
  buckets.set(key, recent);
  if (buckets.size > 5_000) {
    for (const [k, v] of buckets) if (!v.some((t) => now - t < windowMs)) buckets.delete(k);
  }
  return true;
}
