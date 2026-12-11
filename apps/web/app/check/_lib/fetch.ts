import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import type { LookupFunction } from 'node:net';
import zlib from 'node:zlib';
import { isPrivateIp, parsePublicUrl } from './url';

/**
 * Sandboxed fetch for the taste checker's URL mode (CLAUDE.md section 32). Every hop is parsed by
 * parsePublicUrl, and every address DNS returns is checked at connect time (the socket's own
 * lookup), so a host cannot pass the check and then rebind to a private address. Time, size,
 * redirect and content-type limits apply; no cookies or secrets are sent.
 */

export const FETCH_TIMEOUT_MS = 8_000;
export const MAX_PAGE_BYTES = 1_500_000;
export const MAX_SHEET_BYTES = 400_000;
export const MAX_SHEETS = 4;
export const MAX_REDIRECTS = 4;
const USER_AGENT = '1press-taste-checker/1.0 (+https://1press.com/check)';

export type FetchResult =
  { ok: true; url: string; body: string; contentType: string } | { ok: false; reason: string };

class BlockedAddressError extends Error {}

/** DNS lookup that refuses any private, loopback, link-local or metadata address. */
const safeLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { all: true, verbatim: true }, (err, addresses: LookupAddress[]) => {
    if (err) return callback(err, '', 4);
    const list = addresses ?? [];
    if (!list.length || list.some((a) => isPrivateIp(a.address))) {
      return callback(new BlockedAddressError('blocked address'), '', 4);
    }
    const family = typeof options === 'object' && options ? options.family : undefined;
    const usable = family === 4 || family === 6 ? list.filter((a) => a.family === family) : list;
    if (!usable.length) return callback(new BlockedAddressError('no usable address'), '', 4);
    if (typeof options === 'object' && options && 'all' in options && options.all) {
      (callback as unknown as (e: null, a: LookupAddress[]) => void)(null, usable);
      return;
    }
    const first = usable[0]!;
    callback(null, first.address, first.family);
  });
};

function decode(buf: Buffer, encoding: string | undefined, limit: number): Buffer {
  const enc = (encoding ?? '').toLowerCase().trim();
  const opts = { maxOutputLength: limit };
  if (enc === 'gzip' || enc === 'x-gzip') return zlib.gunzipSync(buf, opts);
  if (enc === 'deflate') return zlib.inflateSync(buf, opts);
  if (enc === 'br') return zlib.brotliDecompressSync(buf, opts);
  return buf;
}

function charsetOf(contentType: string): BufferEncoding {
  const m = /charset=["']?([\w-]+)/i.exec(contentType);
  const cs = (m?.[1] ?? 'utf-8').toLowerCase();
  if (cs === 'iso-8859-1' || cs === 'latin1' || cs === 'windows-1252') return 'latin1';
  return 'utf8';
}

type Hop = { status: number; location?: string; contentType: string; body?: Buffer };

function requestOnce(url: URL, accept: string, limit: number, deadline: number): Promise<Hop> {
  return new Promise((resolve, reject) => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return reject(new Error('timeout'));
    const mod = url.protocol === 'https:' ? https : http;
    const req = mod.request(
      url,
      {
        method: 'GET',
        lookup: safeLookup,
        timeout: remaining,
        headers: {
          'user-agent': USER_AGENT,
          accept,
          'accept-encoding': 'gzip, deflate, br',
          'accept-language': 'en',
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const contentType = String(res.headers['content-type'] ?? '');
        if (status >= 300 && status < 400) {
          res.resume();
          resolve({ status, location: res.headers.location, contentType });
          return;
        }
        const declared = Number(res.headers['content-length'] ?? 0);
        if (declared > limit) {
          res.destroy();
          reject(new Error('too-large'));
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (c: Buffer) => {
          size += c.length;
          if (size > limit) {
            res.destroy();
            reject(new Error('too-large'));
            return;
          }
          chunks.push(c);
        });
        res.on('end', () => {
          try {
            resolve({
              status,
              contentType,
              body: decode(Buffer.concat(chunks), res.headers['content-encoding'], limit * 4),
            });
          } catch {
            reject(new Error('decode'));
          }
        });
        res.on('error', reject);
      },
    );
    const timer = setTimeout(() => req.destroy(new Error('timeout')), remaining);
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    req.on('close', () => clearTimeout(timer));
    req.end();
  });
}

function reasonFor(err: unknown): string {
  if (err instanceof BlockedAddressError) return 'Private and local addresses cannot be checked.';
  const msg = err instanceof Error ? err.message : '';
  if (msg === 'timeout') return 'The site took too long to answer.';
  if (msg === 'too-large') return 'That page is too large to check.';
  if (/ENOTFOUND|EAI_AGAIN/.test(msg)) return 'That address could not be found.';
  return 'The site could not be reached.';
}

/** Fetch one public URL, following up to MAX_REDIRECTS redirects, each re-checked. */
export async function safeFetch(
  raw: string,
  opts: { accept: string; types: RegExp; limit: number; timeoutMs?: number },
): Promise<FetchResult> {
  const first = parsePublicUrl(raw);
  if (!first.ok) return first;
  let url = first.url;
  const deadline = Date.now() + (opts.timeoutMs ?? FETCH_TIMEOUT_MS);
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const res = await requestOnce(url, opts.accept, opts.limit, deadline);
      if (res.status >= 300 && res.status < 400) {
        if (!res.location)
          return { ok: false, reason: 'The site sent a redirect with no address.' };
        const next = parsePublicUrl(new URL(res.location, url).toString());
        if (!next.ok) return next;
        url = next.url;
        continue;
      }
      if (res.status >= 400)
        return { ok: false, reason: `The site answered with status ${res.status}.` };
      const type = res.contentType.split(';')[0]?.trim().toLowerCase() ?? '';
      if (!opts.types.test(type)) return { ok: false, reason: 'That address is not a web page.' };
      return {
        ok: true,
        url: url.toString(),
        contentType: type,
        body: (res.body ?? Buffer.alloc(0)).toString(charsetOf(res.contentType)),
      };
    }
    return { ok: false, reason: 'The site redirected too many times.' };
  } catch (err) {
    return { ok: false, reason: reasonFor(err) };
  }
}

/** Stylesheet hrefs from <link rel="stylesheet">, resolved against the page URL. */
export function stylesheetHrefs(html: string, base: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/\brel\s*=\s*["']?[^"'>]*\bstylesheet\b/i.test(tag)) continue;
    const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
    const value = (href?.[1] ?? href?.[2] ?? href?.[3] ?? '').trim();
    if (!value) continue;
    try {
      const abs = new URL(value.replace(/&amp;/g, '&'), base);
      if (abs.protocol === 'http:' || abs.protocol === 'https:') out.push(abs.toString());
    } catch {
      // ignore bad hrefs
    }
    if (out.length >= MAX_SHEETS) break;
  }
  return [...new Set(out)];
}

/**
 * Prepare fetched HTML for the code checker: drop scripts, put linked stylesheets first as
 * <style> blocks so they survive the checker's input cap.
 */
export function pageSource(html: string, sheets: string[]): string {
  const body = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, '')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, '<svg></svg>');
  const styles = sheets.map((css) => `<style>${css}</style>`).join('\n');
  return styles ? `${styles}\n${body}` : body;
}

/** Fetch a public page and its first stylesheets as one HTML source for the checker. */
export async function fetchPageForCheck(
  raw: string,
): Promise<{ ok: true; url: string; source: string } | { ok: false; reason: string }> {
  const page = await safeFetch(raw, {
    accept: 'text/html,application/xhtml+xml;q=0.9,text/css;q=0.5',
    types: /^(text\/html|application\/xhtml\+xml|text\/css|text\/plain)$/,
    limit: MAX_PAGE_BYTES,
  });
  if (!page.ok) return page;
  if (page.contentType === 'text/css') return { ok: true, url: page.url, source: page.body };
  const hrefs = stylesheetHrefs(page.body, page.url);
  const sheets = await Promise.all(
    hrefs.map(async (href) => {
      const r = await safeFetch(href, {
        accept: 'text/css,*/*;q=0.1',
        types: /^(text\/css|text\/plain)$/,
        limit: MAX_SHEET_BYTES,
        timeoutMs: 5_000,
      });
      return r.ok ? r.body : '';
    }),
  );
  return { ok: true, url: page.url, source: pageSource(page.body, sheets.filter(Boolean)) };
}
