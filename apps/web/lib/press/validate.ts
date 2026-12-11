/**
 * Pure input checks for Press my app and Taste DNA. Format checks only: the worker runs the real
 * safe-fetch check (public addresses, no metadata endpoints) before it opens anything.
 */

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
export const MAX_URL_LENGTH = 2048;

export type UrlCheck = { ok: true; url: string } | { ok: false; error: string };

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

/** Hosts allowed despite looking private, for local tests (PRESS_ALLOW_HOSTS=127.0.0.1,localhost). */
export function allowedHosts(env: string | undefined = process.env.PRESS_ALLOW_HOSTS): string[] {
  return (env ?? '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
}

function isPrivateLiteral(host: string): boolean {
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return true;
  if (host.startsWith('[')) return true; // IPv6 literals: leave them to nobody
  if (!IPV4.test(host)) return false;
  const [a = 0, b = 0] = host.split('.').map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    a >= 224
  );
}

/** Check a pasted URL. Adds https:// when the scheme is missing, like a browser address bar. */
export function checkPressUrl(raw: string, allow: string[] = allowedHosts()): UrlCheck {
  const text = raw.trim();
  if (!text) return { ok: false, error: 'Paste a link to your app.' };
  if (text.length > MAX_URL_LENGTH) return { ok: false, error: 'That link is too long.' };
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`;
  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    return { ok: false, error: 'That does not look like a link. Try https://your-app.com.' };
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:')
    return { ok: false, error: 'Only http and https links can be pressed.' };
  if (u.username || u.password)
    return { ok: false, error: 'Remove the user name and password from the link.' };
  const host = u.hostname.toLowerCase();
  const allowed = allow.includes(host);
  if (!allowed) {
    if (isPrivateLiteral(host)) return { ok: false, error: 'Only public websites can be pressed.' };
    if (!host.includes('.') || IPV4.test(host))
      return { ok: false, error: 'Use the public address of your app, like your-app.com.' };
  }
  return { ok: true, url: u.toString() };
}

export type DomainCheck = { ok: true; domain: string } | { ok: false };

const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

/**
 * Normalize a /dna/[domain] segment: lowercase, no scheme, path, port, trailing dot or leading
 * "www.". Must be a public-looking hostname with a letter-only top-level domain.
 */
export function normalizeDomain(raw: string): DomainCheck {
  let s = raw;
  try {
    s = decodeURIComponent(raw);
  } catch {
    return { ok: false };
  }
  s = s.trim().toLowerCase();
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  s = s.split(/[/?#]/)[0] ?? '';
  s = s.replace(/:\d+$/, '').replace(/\.$/, '');
  if (s.startsWith('www.')) s = s.slice(4);
  if (!s || s.length > 253) return { ok: false };
  const labels = s.split('.');
  if (labels.length < 2) return { ok: false };
  if (!labels.every((l) => LABEL.test(l))) return { ok: false };
  const tld = labels[labels.length - 1] ?? '';
  if (!/^[a-z]{2,63}$/.test(tld)) return { ok: false };
  return { ok: true, domain: s };
}

export type ImageKind = { ext: 'png' | 'jpg' | 'webp'; type: string };

/** Sniff an upload by its magic bytes; the file name and declared type are not trusted. */
export function sniffImage(bytes: Uint8Array): ImageKind | null {
  const b = (i: number) => bytes[i] ?? -1;
  if (
    b(0) === 0x89 &&
    b(1) === 0x50 &&
    b(2) === 0x4e &&
    b(3) === 0x47 &&
    b(4) === 0x0d &&
    b(5) === 0x0a &&
    b(6) === 0x1a &&
    b(7) === 0x0a
  )
    return { ext: 'png', type: 'image/png' };
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return { ext: 'jpg', type: 'image/jpeg' };
  const ascii = (from: number, len: number) =>
    String.fromCharCode(...Array.from(bytes.subarray(from, from + len)));
  if (bytes.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP')
    return { ext: 'webp', type: 'image/webp' };
  return null;
}

export type UploadCheck = { ok: true; kind: ImageKind } | { ok: false; error: string };

export function checkUpload(bytes: Uint8Array): UploadCheck {
  if (bytes.length === 0) return { ok: false, error: 'That file is empty.' };
  if (bytes.length > MAX_UPLOAD_BYTES)
    return { ok: false, error: 'Screenshots can be up to 8 MB.' };
  const kind = sniffImage(bytes);
  if (!kind) return { ok: false, error: 'Use a PNG, JPEG or WebP screenshot.' };
  return { ok: true, kind };
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: string) => UUID.test(s);

/** Plain one-line reading of a score. */
export function scoreVerdict(score: number, withMarks = true): string {
  if (score >= 85) return 'Strong taste. Only small fixes left.';
  if (score >= 70)
    return withMarks
      ? 'A solid base. The marks below hold it back.'
      : 'A solid base with a few rough edges.';
  if (score >= 50)
    return withMarks ? 'Generic in places. Start with the first mark.' : 'Generic in places.';
  return withMarks
    ? 'Mostly default styling. The fixes below make the biggest difference.'
    : 'Mostly default styling.';
}
