/**
 * URL safety for Press my app and Taste DNA (CLAUDE.md section 32): public http(s) only, no
 * credentials, default ports, and every resolved address must be public. Private, loopback,
 * link-local, CGNAT, multicast, documentation and metadata ranges are blocked for IPv4 and IPv6.
 *
 * PRESS_ALLOW_HOSTS (comma list, e.g. "127.0.0.1,localhost") lets local tests press fixture
 * servers; it is ignored when NODE_ENV=production.
 */
import { lookup as dnsLookup } from 'node:dns/promises';
import net from 'node:net';

export class UnsafeUrlError extends Error {
  constructor(
    message: string,
    readonly reason: string,
  ) {
    super(message);
    this.name = 'UnsafeUrlError';
  }
}

export type Lookup = (host: string) => Promise<{ address: string; family: number }[]>;

const defaultLookup: Lookup = (host) => dnsLookup(host, { all: true, verbatim: true });

export function allowedDevHosts(): Set<string> {
  if (process.env.NODE_ENV === 'production') return new Set();
  return new Set(
    (process.env.PRESS_ALLOW_HOSTS ?? '')
      .split(',')
      .map((h) =>
        h
          .trim()
          .toLowerCase()
          .replace(/^\[|\]$/g, ''),
      )
      .filter(Boolean),
  );
}

function bareHost(u: URL): string {
  return u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
}

function v4ToInt(ip: string): number {
  return ip.split('.').reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

const V4_BLOCKS: [string, number][] = [
  ['0.0.0.0', 8], // "this" network
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // CGNAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local, cloud metadata (169.254.169.254)
  ['172.16.0.0', 12], // private
  ['192.0.0.0', 24], // IETF protocol assignments
  ['192.0.2.0', 24], // TEST-NET-1
  ['192.88.99.0', 24], // 6to4 relay
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // TEST-NET-2
  ['203.0.113.0', 24], // TEST-NET-3
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved and broadcast
];

export function isBlockedIPv4(ip: string): boolean {
  const n = v4ToInt(ip);
  return V4_BLOCKS.some(([base, bits]) => {
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
    return (n & mask) === (v4ToInt(base) & mask);
  });
}

/** Expand an IPv6 address to 8 16-bit groups (handles :: and embedded IPv4). */
export function expandIPv6(ip: string): number[] {
  let addr = ip.toLowerCase().split('%')[0]!;
  const v4 = addr.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) {
    const n = v4ToInt(v4[1]!);
    addr = addr.replace(v4[1]!, `${(n >>> 16).toString(16)}:${(n & 0xffff).toString(16)}`);
  }
  const [head, tail] = addr.split('::') as [string, string | undefined];
  const h = head ? head.split(':') : [];
  const t = tail !== undefined && tail !== '' ? tail.split(':') : [];
  const fill = addr.includes('::') ? 8 - h.length - t.length : 0;
  const groups = [...h, ...Array(Math.max(0, fill)).fill('0'), ...t].map((g) => parseInt(g, 16));
  if (groups.length !== 8 || groups.some((g) => Number.isNaN(g))) {
    throw new UnsafeUrlError(`Invalid IPv6 address ${ip}`, 'bad_ip');
  }
  return groups;
}

export function isBlockedIPv6(ip: string): boolean {
  const g = expandIPv6(ip);
  const embedded = (hi: number, lo: number) => `${hi >> 8}.${hi & 0xff}.${lo >> 8}.${lo & 0xff}`;
  const allZero = (from: number, to: number) => g.slice(from, to).every((x) => x === 0);
  if (allZero(0, 8)) return true; // ::
  if (allZero(0, 7) && g[7] === 1) return true; // ::1
  // IPv4-mapped ::ffff:a.b.c.d and IPv4-compatible ::a.b.c.d
  if (allZero(0, 5) && (g[5] === 0xffff || g[5] === 0))
    return isBlockedIPv4(embedded(g[6]!, g[7]!));
  // NAT64 64:ff9b::/96
  if (g[0] === 0x64 && g[1] === 0xff9b && allZero(2, 6))
    return isBlockedIPv4(embedded(g[6]!, g[7]!));
  // 6to4 2002::/16 embeds an IPv4 address in groups 1-2
  if (g[0] === 0x2002) return isBlockedIPv4(embedded(g[1]!, g[2]!));
  if (g[0] === 0x100 && allZero(1, 4)) return true; // discard 100::/64
  if (g[0] === 0x2001 && g[1] === 0) return true; // Teredo 2001::/32
  if (g[0] === 0x2001 && g[1] === 0xdb8) return true; // documentation
  if ((g[0]! & 0xfe00) === 0xfc00) return true; // unique local fc00::/7 (incl. fd00:ec2::254)
  if ((g[0]! & 0xffc0) === 0xfe80) return true; // link-local
  if ((g[0]! & 0xffc0) === 0xfec0) return true; // site-local (deprecated)
  if ((g[0]! & 0xff00) === 0xff00) return true; // multicast
  return false;
}

export function isBlockedIp(ip: string): boolean {
  const kind = net.isIP(ip);
  if (kind === 4) return isBlockedIPv4(ip);
  if (kind === 6) return isBlockedIPv6(ip);
  return true;
}

const BLOCKED_NAMES = /(^|\.)(localhost|local|internal|localdomain|home\.arpa|intranet|lan)$/i;

/** Syntactic checks only (no DNS). Throws UnsafeUrlError. */
export function parsePressUrl(raw: string): URL {
  let u: URL;
  try {
    u = new URL(String(raw).trim());
  } catch {
    throw new UnsafeUrlError('That does not look like a web address.', 'invalid');
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    throw new UnsafeUrlError('Only http and https pages can be pressed.', 'protocol');
  }
  if (u.username || u.password) {
    throw new UnsafeUrlError(
      'Addresses with a username or password cannot be pressed.',
      'credentials',
    );
  }
  const host = bareHost(u);
  const dev = allowedDevHosts();
  if (dev.has(host)) return u;
  if (u.port !== '' && u.port !== '80' && u.port !== '443') {
    throw new UnsafeUrlError('Only standard web ports (80 and 443) can be pressed.', 'port');
  }
  if (!host || BLOCKED_NAMES.test(host) || (!host.includes('.') && net.isIP(host) === 0)) {
    throw new UnsafeUrlError('Only public websites can be pressed.', 'private_host');
  }
  if (net.isIP(host) && isBlockedIp(host)) {
    throw new UnsafeUrlError('Only public websites can be pressed.', 'private_ip');
  }
  return u;
}

/** Full check: syntax plus DNS. Every resolved address must be public. */
export async function assertSafeUrl(raw: string, lookup: Lookup = defaultLookup): Promise<URL> {
  const u = parsePressUrl(raw);
  const host = bareHost(u);
  if (allowedDevHosts().has(host)) return u;
  if (net.isIP(host)) return u; // literal already checked
  let addrs: { address: string }[];
  try {
    addrs = await lookup(host);
  } catch {
    throw new UnsafeUrlError(`We could not find ${host}. Check the address.`, 'dns');
  }
  if (addrs.length === 0) throw new UnsafeUrlError(`We could not find ${host}.`, 'dns');
  for (const a of addrs) {
    if (isBlockedIp(a.address)) {
      throw new UnsafeUrlError('Only public websites can be pressed.', 'private_ip');
    }
  }
  return u;
}

/**
 * Per-job host checker for in-page requests (Playwright route interception). Caches the DNS
 * verdict per host for the life of one capture.
 */
export function createRequestGuard(lookup: Lookup = defaultLookup) {
  const cache = new Map<string, Promise<boolean>>();
  return async function allowed(rawUrl: string): Promise<boolean> {
    if (rawUrl.startsWith('data:') || rawUrl.startsWith('blob:') || rawUrl === 'about:blank')
      return true;
    let u: URL;
    try {
      u = new URL(rawUrl);
    } catch {
      return false;
    }
    const key = `${u.protocol}//${u.host}`;
    let verdict = cache.get(key);
    if (!verdict) {
      verdict = assertSafeUrl(rawUrl, lookup).then(
        () => true,
        () => false,
      );
      cache.set(key, verdict);
    }
    return verdict;
  };
}
