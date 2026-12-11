/**
 * safeFetch: the only way worker code fetches a URL outside the browser.
 * - checkUrl on the first URL and on every redirect hop (max 5, followed manually).
 * - The connection is pinned to the addresses the guard approved (custom DNS lookup), so a
 *   DNS answer that changes between check and connect (rebinding) cannot reach a private host.
 * - Body size limited while streaming; whole request bounded by a timeout.
 * - Our user agent; optional robots.txt check per hop.
 */
import http from 'node:http';
import https from 'node:https';
import type { LookupFunction } from 'node:net';
import { config } from '../config';
import { BlockedUrlError, checkUrl, type GuardOptions } from './url-guard';
import { RobotsCache } from './robots';

/** Response header limit (D-engine-24). */
export const MAX_HEADER_BYTES = 128 * 1024;

export interface SafeFetchOptions {
  /** Max body bytes (default 5 MB). */
  maxBytes?: number;
  /** Whole-request timeout in ms, all hops included (default 15s). */
  timeoutMs?: number;
  /** Accept header (default any). */
  accept?: string;
  /** Refuse URLs disallowed for our agent by robots.txt (default false). */
  robots?: boolean;
  /** Max redirects (default 5). */
  maxRedirects?: number;
  method?: 'GET' | 'HEAD';
  guard?: GuardOptions;
}

export interface SafeResponse {
  url: string;
  status: number;
  headers: Record<string, string>;
  contentType: string;
  body: Buffer;
  /** Every URL visited, first to last. */
  chain: string[];
  text(): string;
}

export class FetchLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FetchLimitError';
  }
}

const REDIRECTS = new Set([301, 302, 303, 307, 308]);

/** A DNS lookup that only ever returns the pre-approved addresses. */
export function pinnedLookup(addresses: readonly string[]): LookupFunction {
  const entries = addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }));
  return ((
    _hostname: string,
    options: { all?: boolean } | number,
    cb: (...args: unknown[]) => void,
  ) => {
    const all = typeof options === 'object' && options !== null && options.all;
    const first = entries[0];
    if (!first) return cb(new Error('no approved address'));
    if (all) cb(null, entries);
    else cb(null, first.address, first.family);
  }) as unknown as LookupFunction;
}

interface Hop {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
}

function requestOnce(
  url: URL,
  addresses: string[],
  opts: Required<Pick<SafeFetchOptions, 'maxBytes' | 'accept' | 'method'>>,
  signal: AbortSignal,
): Promise<Hop> {
  return new Promise((resolve, reject) => {
    const mod = url.protocol === 'https:' ? https : http;
    const req = mod.request(
      url,
      {
        method: opts.method,
        lookup: pinnedLookup(addresses),
        signal,
        // Some sites send long CSP and link headers; Node's 16 KB default rejects them.
        maxHeaderSize: MAX_HEADER_BYTES,
        headers: {
          'user-agent': config.userAgent,
          accept: opts.accept,
          'accept-encoding': 'identity',
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (REDIRECTS.has(status)) {
          res.resume();
          resolve({ status, headers: res.headers, body: Buffer.alloc(0) });
          return;
        }
        const declared = Number(res.headers['content-length'] ?? NaN);
        if (Number.isFinite(declared) && declared > opts.maxBytes) {
          res.destroy();
          reject(new FetchLimitError(`body exceeds ${opts.maxBytes} bytes`));
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > opts.maxBytes) {
            res.destroy();
            reject(new FetchLimitError(`body exceeds ${opts.maxBytes} bytes`));
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => resolve({ status, headers: res.headers, body: Buffer.concat(chunks) }));
        res.on('error', reject);
      },
    );
    req.on('error', reject);
    req.end();
  });
}

function flatHeaders(h: http.IncomingHttpHeaders): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(h))
    if (v !== undefined) out[k] = Array.isArray(v) ? v.join(', ') : v;
  return out;
}

let defaultRobots: RobotsCache | null = null;
/** Process-wide robots cache, fetching through safeFetch itself. */
export function robotsCache(guard?: GuardOptions): RobotsCache {
  const fetcher = async (url: string) => {
    try {
      const r = await safeFetch(url, {
        maxBytes: 512 * 1024,
        timeoutMs: 10_000,
        accept: 'text/plain',
        guard,
      });
      return { status: r.status, body: r.text() };
    } catch (e) {
      if (e instanceof BlockedUrlError) return { status: 403, body: '' };
      return { status: 0, body: '' };
    }
  };
  if (guard) return new RobotsCache(fetcher);
  defaultRobots ??= new RobotsCache(fetcher);
  return defaultRobots;
}

export async function safeFetch(
  input: string | URL,
  options: SafeFetchOptions = {},
): Promise<SafeResponse> {
  const opts = {
    maxBytes: options.maxBytes ?? 5 * 1024 * 1024,
    accept: options.accept ?? '*/*',
    method: options.method ?? 'GET',
  };
  const maxRedirects = options.maxRedirects ?? 5;
  const signal = AbortSignal.timeout(options.timeoutMs ?? 15_000);
  const robots = options.robots ? robotsCache(options.guard) : null;
  const chain: string[] = [];
  let current = String(input);

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const guard = await checkUrl(current, options.guard);
    if (!guard.ok) throw new BlockedUrlError(current, guard.reason);
    const url = guard.url;
    if (robots && !(await robots.isAllowed(url)))
      throw new BlockedUrlError(url.href, 'disallowed by robots.txt');
    chain.push(url.href);

    let res: Hop;
    try {
      res = await requestOnce(url, guard.addresses, opts, signal);
    } catch (e) {
      if (signal.aborted)
        throw new FetchLimitError(`timed out after ${options.timeoutMs ?? 15_000} ms`);
      throw e;
    }
    if (REDIRECTS.has(res.status)) {
      const loc = res.headers.location;
      if (!loc) throw new Error(`redirect ${res.status} without location from ${url.href}`);
      current = new URL(loc, url).href;
      continue;
    }
    const headers = flatHeaders(res.headers);
    const body = res.body;
    return {
      url: url.href,
      status: res.status,
      headers,
      contentType: headers['content-type'] ?? '',
      body,
      chain,
      text: () => body.toString('utf8'),
    };
  }
  throw new FetchLimitError(`more than ${maxRedirects} redirects`);
}
