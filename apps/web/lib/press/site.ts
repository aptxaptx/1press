/** Absolute site origin for share links and Open Graph images. */
import { headers } from 'next/headers';

export async function siteOrigin(): Promise<string> {
  const env = process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL;
  if (env) return env.replace(/\/+$/, '');
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host');
  if (!host) return 'https://1press.com';
  const proto =
    h.get('x-forwarded-proto') ??
    (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https');
  return `${proto}://${host}`;
}

/** The taste's public name for a press result, e.g. "Linear-inspired". */
export const TASTE_FALLBACK_LABEL = 'Custom taste';
