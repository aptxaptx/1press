/**
 * Pure URL and IP checks for the taste checker's URL mode (CLAUDE.md section 32): public http(s)
 * only; private ranges, loopback, link-local and metadata endpoints are blocked. No I/O here so it
 * can be unit tested; the fetch itself lives in fetch.ts and re-checks every resolved address.
 */
import { isIP } from 'node:net';

export const ALLOWED_PORTS = new Set(['', '80', '443']);

/** Hostnames that must never be fetched, whatever they resolve to. */
const BLOCKED_HOSTS = [
  /^localhost$/,
  /\.localhost$/,
  /\.local$/,
  /\.internal$/,
  /\.home\.arpa$/,
  /^metadata$/,
  /^metadata\.google\.internal$/,
];

export type UrlCheck = { ok: true; url: URL } | { ok: false; reason: string };

/** Parse user input into a URL that is safe to request, before DNS. Adds https:// when missing. */
export function parsePublicUrl(raw: string): UrlCheck {
  const text = String(raw ?? '').trim();
  if (!text) return { ok: false, reason: 'Enter a URL.' };
  if (text.length > 2048) return { ok: false, reason: 'That URL is too long.' };
  const withScheme =
    /^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[^/:]+:\d+(\/|$)/.test(text) ? text : `https://${text}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return { ok: false, reason: 'That does not look like a URL.' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:')
    return { ok: false, reason: 'Only http and https URLs can be checked.' };
  if (url.username || url.password)
    return { ok: false, reason: 'URLs with a username or password cannot be checked.' };
  if (!ALLOWED_PORTS.has(url.port))
    return { ok: false, reason: 'Only the standard ports 80 and 443 can be checked.' };
  const host = hostOf(url);
  if (!host || (!host.includes('.') && isIP(host) === 0))
    return { ok: false, reason: 'Enter a public website address.' };
  if (BLOCKED_HOSTS.some((re) => re.test(host)))
    return { ok: false, reason: 'Private and local addresses cannot be checked.' };
  if (isIP(host) !== 0 && isPrivateIp(host))
    return { ok: false, reason: 'Private and local addresses cannot be checked.' };
  url.hash = '';
  return { ok: true, url };
}

/** Lowercase hostname without IPv6 brackets or a trailing dot. */
export function hostOf(url: URL): string {
  return url.hostname
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '')
    .toLowerCase();
}

function v4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let n = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const v = Number(p);
    if (v > 255) return null;
    n = n * 256 + v;
  }
  return n;
}

const V4_BLOCKED: [string, number][] = [
  ['0.0.0.0', 8], // this network
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local, cloud metadata (169.254.169.254)
  ['172.16.0.0', 12], // private
  ['192.0.0.0', 24], // IETF protocol assignments
  ['192.0.2.0', 24], // documentation
  ['192.88.99.0', 24], // 6to4 relay
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // documentation
  ['203.0.113.0', 24], // documentation
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved and broadcast
];

function inV4(n: number, base: string, bits: number): boolean {
  const b = v4ToInt(base);
  if (b === null) return false;
  const size = 2 ** (32 - bits);
  return n >= b && n < b + size;
}

/** Expand an IPv6 address into 8 16-bit groups. Handles :: and an embedded IPv4 tail. */
function v6Groups(ip: string): number[] | null {
  let s = ip.toLowerCase().split('%')[0] ?? '';
  const tail = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(s);
  if (tail?.[1]) {
    const n = v4ToInt(tail[1]);
    if (n === null) return null;
    s =
      s.slice(0, -tail[1].length) +
      `${((n >>> 16) & 0xffff).toString(16)}:${(n & 0xffff).toString(16)}`;
  }
  const halves = s.split('::');
  if (halves.length > 2) return null;
  const parse = (h: string) =>
    h ? h.split(':').map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN)) : [];
  const head = parse(halves[0] ?? '');
  const rest = halves.length === 2 ? parse(halves[1] ?? '') : [];
  const fill = 8 - head.length - rest.length;
  if (halves.length === 1 && head.length !== 8) return null;
  if (fill < 0) return null;
  const groups = [...head, ...Array<number>(halves.length === 2 ? fill : 0).fill(0), ...rest];
  return groups.length === 8 && groups.every((g) => Number.isFinite(g)) ? groups : null;
}

/** True for any address that is not plainly public unicast. Unparseable input counts as private. */
export function isPrivateIp(ip: string): boolean {
  const kind = isIP(ip.split('%')[0] ?? '');
  if (kind === 4) {
    const n = v4ToInt(ip);
    if (n === null) return true;
    return V4_BLOCKED.some(([base, bits]) => inV4(n, base, bits));
  }
  if (kind === 6) {
    const g = v6Groups(ip);
    if (!g) return true;
    const [a = 0, b = 0] = g;
    const v4 = () => `${g[6]! >>> 8}.${g[6]! & 0xff}.${g[7]! >>> 8}.${g[7]! & 0xff}`;
    if (g.every((x) => x === 0)) return true; // ::
    if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return true; // ::1
    // IPv4-mapped ::ffff:a.b.c.d and IPv4-compatible ::a.b.c.d
    if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0))
      return isPrivateIp(v4());
    if (a === 0x64 && b === 0xff9b) return isPrivateIp(v4()); // NAT64 64:ff9b::/96
    if (a === 0x2002) return isPrivateIp(`${b >>> 8}.${b & 0xff}.${g[2]! >>> 8}.${g[2]! & 0xff}`); // 6to4
    if ((a & 0xfe00) === 0xfc00) return true; // unique local fc00::/7
    if ((a & 0xffc0) === 0xfe80) return true; // link-local fe80::/10
    if ((a & 0xffc0) === 0xfec0) return true; // site-local fec0::/10
    if ((a & 0xff00) === 0xff00) return true; // multicast
    if (a === 0x2001 && b === 0x0db8) return true; // documentation
    if (a === 0x0100 && g[1] === 0 && g[2] === 0 && g[3] === 0) return true; // discard 100::/64
    if (a === 0x2001 && b < 0x0200) return true; // Teredo and other IETF 2001::/23
    return false;
  }
  return true;
}
