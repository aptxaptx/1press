/**
 * Guard proxy for the capture browser. Chromium sends every request (navigations, redirects,
 * sub-resources, iframes, workers, websockets) through this local proxy, which runs checkUrl
 * on each one and connects to the approved address only. Playwright route handlers do not see
 * redirect hops, and the browser resolves DNS itself, so the proxy is the hard boundary; the
 * route handler in capture.ts is a fast first filter.
 */
import http from 'node:http';
import net from 'node:net';
import type { Duplex } from 'node:stream';
import { checkUrl, type GuardOptions } from './url-guard';
import { pinnedLookup } from './safe-fetch';

export interface GuardProxy {
  /** e.g. http://127.0.0.1:53211 */
  url: string;
  port: number;
  /** Requests seen and requests refused (with reasons), for logs and tests. */
  stats: { requests: number; blocked: string[] };
  close(): Promise<void>;
}

const HOP_HEADERS = new Set([
  'proxy-connection',
  'proxy-authorization',
  'connection',
  'keep-alive',
  'te',
  'trailer',
  'upgrade',
]);

export async function startGuardProxy(guard: GuardOptions = {}): Promise<GuardProxy> {
  const stats = { requests: 0, blocked: [] as string[] };
  const sockets = new Set<Duplex>();
  const track = (s: Duplex) => {
    sockets.add(s);
    s.on('close', () => sockets.delete(s));
  };

  const server = http.createServer(async (req, res) => {
    stats.requests++;
    const target = req.url ?? '';
    const g = await checkUrl(target, guard);
    if (!g.ok) {
      stats.blocked.push(`${target} (${g.reason})`);
      res
        .writeHead(403, { 'content-type': 'text/plain' })
        .end(`Blocked by 1press guard: ${g.reason}`);
      return;
    }
    const headers: http.OutgoingHttpHeaders = {};
    for (const [k, v] of Object.entries(req.headers))
      if (!HOP_HEADERS.has(k) && v !== undefined) headers[k] = v;
    const up = http.request(
      g.url,
      { method: req.method, headers, lookup: pinnedLookup(g.addresses), timeout: 30_000 },
      (upRes) => {
        const out: http.OutgoingHttpHeaders = {};
        for (const [k, v] of Object.entries(upRes.headers))
          if (!HOP_HEADERS.has(k) && v !== undefined) out[k] = v;
        res.writeHead(upRes.statusCode ?? 502, out);
        upRes.pipe(res);
      },
    );
    up.on('timeout', () => up.destroy(new Error('upstream timeout')));
    up.on('error', () => {
      if (!res.headersSent) res.writeHead(502).end();
      else res.destroy();
    });
    req.pipe(up);
  });

  server.on('connection', track);

  server.on('connect', async (req: http.IncomingMessage, client: Duplex, head: Buffer) => {
    stats.requests++;
    track(client);
    client.on('error', () => client.destroy());
    const [hostRaw, portRaw] = splitHostPort(req.url ?? '');
    const port = Number(portRaw || 443);
    const scheme = port === 80 || port === 8080 ? 'http' : 'https';
    const target = `${scheme}://${hostRaw}:${port}/`;
    const g = await checkUrl(target, guard);
    if (!g.ok) {
      stats.blocked.push(`${req.url} (${g.reason})`);
      client.end('HTTP/1.1 403 Forbidden\r\n\r\n');
      return;
    }
    const upstream = net.connect({ host: g.addresses[0], port, timeout: 30_000 });
    track(upstream);
    upstream.on('timeout', () => upstream.destroy());
    upstream.on('error', () => client.destroy());
    upstream.once('connect', () => {
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head.length) upstream.write(head);
      upstream.pipe(client);
      client.pipe(upstream);
    });
    client.on('close', () => upstream.destroy());
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;

  return {
    url: `http://127.0.0.1:${port}`,
    port,
    stats,
    close: () =>
      new Promise<void>((resolve) => {
        for (const s of sockets) s.destroy();
        server.close(() => resolve());
      }),
  };
}

/** "host:port" or "[v6]:port" -> [host, port]. */
export function splitHostPort(s: string): [string, string] {
  if (s.startsWith('[')) {
    const end = s.indexOf(']');
    return [s.slice(0, end + 1), s.slice(end + 2)];
  }
  const i = s.lastIndexOf(':');
  return i < 0 ? [s, ''] : [s.slice(0, i), s.slice(i + 1)];
}
