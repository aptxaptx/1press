/**
 * URL guard for every server-side fetch (Explorer capture, Press my app, checker, Taste DNA).
 * Section 32: public http(s) only, private ranges and metadata endpoints blocked.
 *
 * Policy (D-engine-01):
 * - Schemes: http and https only. No credentials in the URL.
 * - Ports: default, 80, 443, 8080 and 8443 only.
 * - Hostnames: single-label names, localhost, *.local, *.internal, *.localhost and known cloud
 *   metadata names are refused before DNS.
 * - Addresses: every resolved address must be public unicast. Anything ipaddr.js does not
 *   classify as "unicast" is refused (private, loopback, link-local, CGNAT, multicast,
 *   unspecified, broadcast, reserved, unique-local, IPv4-mapped/6to4/Teredo/NAT64 that embed
 *   an IPv4 address, documentation ranges).
 * - WHATWG URL parsing normalizes decimal, octal and hex IPv4 forms, so checks run on the
 *   normalized hostname.
 */
import { lookup } from 'node:dns/promises';
import ipaddr from 'ipaddr.js';

export const ALLOWED_PORTS: readonly number[] = [80, 443, 8080, 8443];

const BLOCKED_HOSTS = new Set([
  'localhost',
  'metadata',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
  'instance-data.ec2.internal',
  'metadata.azure.com',
  'metadata.packet.net',
  'metadata.platformequinix.com',
  'kubernetes.default',
  'kubernetes.default.svc',
]);
const BLOCKED_SUFFIXES = [
  '.localhost',
  '.local',
  '.internal',
  '.localdomain',
  '.home.arpa',
  '.svc',
  '.cluster.local',
];

export type Resolver = (hostname: string) => Promise<string[]>;

export interface GuardOptions {
  /** DNS resolver, injectable for tests. Defaults to the system resolver (all addresses). */
  resolve?: Resolver;
  /** Exact addresses exempt from the range check. Tests only (a local fixture server). */
  allowAddresses?: readonly string[];
  /** Extra ports allowed. Tests only. */
  allowPorts?: readonly number[];
}

export type GuardResult =
  { ok: true; url: URL; addresses: string[] } | { ok: false; reason: string };

export class BlockedUrlError extends Error {
  constructor(
    readonly url: string,
    readonly reason: string,
  ) {
    super(`Blocked URL ${url}: ${reason}`);
    this.name = 'BlockedUrlError';
  }
}

export const systemResolver: Resolver = async (hostname) => {
  const res = await lookup(hostname, { all: true, verbatim: true });
  return res.map((r) => r.address);
};

/** Strip IPv6 brackets and a trailing dot, lowercase. */
export function normalizeHost(hostname: string): string {
  let h = hostname.toLowerCase();
  if (h.startsWith('[') && h.endsWith(']')) h = h.slice(1, -1);
  while (h.endsWith('.')) h = h.slice(0, -1);
  return h;
}

/** True when the address is not public unicast (or not an IP at all). */
export function isBlockedAddress(ip: string): boolean {
  const raw = normalizeHost(ip).split('%')[0] ?? '';
  if (!ipaddr.isValid(raw)) return true;
  let addr = ipaddr.parse(raw);
  if (addr.kind() === 'ipv6') {
    const v6 = addr as ipaddr.IPv6;
    if (v6.isIPv4MappedAddress()) addr = v6.toIPv4Address();
  }
  return addr.range() !== 'unicast';
}

function hostnameReason(host: string): string | null {
  if (!host) return 'empty hostname';
  if (BLOCKED_HOSTS.has(host)) return `hostname ${host} is internal`;
  if (BLOCKED_SUFFIXES.some((s) => host.endsWith(s))) return `hostname ${host} is internal`;
  if (!ipaddr.isValid(host) && !host.includes('.'))
    return `single-label hostname ${host} is not public`;
  return null;
}

/** Synchronous checks that need no DNS: scheme, credentials, port, hostname. */
export function checkUrlShape(input: string | URL, opts: GuardOptions = {}): GuardResult {
  let url: URL;
  try {
    url = new URL(String(input));
  } catch {
    return { ok: false, reason: 'invalid URL' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, reason: `scheme ${url.protocol.replace(':', '')} is not allowed` };
  }
  if (url.username || url.password)
    return { ok: false, reason: 'credentials in URL are not allowed' };
  if (url.port) {
    const port = Number(url.port);
    if (!ALLOWED_PORTS.includes(port) && !(opts.allowPorts ?? []).includes(port)) {
      return { ok: false, reason: `port ${port} is not allowed` };
    }
  }
  const host = normalizeHost(url.hostname);
  const why = hostnameReason(host);
  if (why) return { ok: false, reason: why };
  return { ok: true, url, addresses: [] };
}

function addressAllowed(ip: string, opts: GuardOptions): boolean {
  const n = normalizeHost(ip);
  if ((opts.allowAddresses ?? []).some((a) => normalizeHost(a) === n)) return true;
  return !isBlockedAddress(n);
}

/** Checks a list of resolved addresses; returns a reason when any one is blocked. */
export function checkAddresses(
  host: string,
  addresses: readonly string[],
  opts: GuardOptions = {},
): string | null {
  if (addresses.length === 0) return `hostname ${host} did not resolve`;
  for (const a of addresses) {
    if (!addressAllowed(a, opts)) return `address ${a} for ${host} is private or reserved`;
  }
  return null;
}

/** Full check: shape, then DNS, then every resolved address. */
export async function checkUrl(input: string | URL, opts: GuardOptions = {}): Promise<GuardResult> {
  const shape = checkUrlShape(input, opts);
  if (!shape.ok) return shape;
  const host = normalizeHost(shape.url.hostname);
  let addresses: string[];
  if (ipaddr.isValid(host)) {
    addresses = [host];
  } else {
    try {
      addresses = await (opts.resolve ?? systemResolver)(host);
    } catch {
      return { ok: false, reason: `hostname ${host} did not resolve` };
    }
  }
  const why = checkAddresses(host, addresses, opts);
  if (why) return { ok: false, reason: why };
  return { ok: true, url: shape.url, addresses };
}

/** Like checkUrl but throws BlockedUrlError. */
export async function assertUrl(
  input: string | URL,
  opts: GuardOptions = {},
): Promise<{ url: URL; addresses: string[] }> {
  const r = await checkUrl(input, opts);
  if (!r.ok) throw new BlockedUrlError(String(input), r.reason);
  return { url: r.url, addresses: r.addresses };
}
