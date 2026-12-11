import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { safeFetch, FetchLimitError } from '../src/net/safe-fetch';
import { BlockedUrlError, type GuardOptions } from '../src/net/url-guard';

let server: http.Server;
let base: string;
let guard: GuardOptions;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const u = new URL(req.url ?? '/', 'http://x');
    switch (u.pathname) {
      case '/ok':
        res
          .writeHead(200, { 'content-type': 'text/plain' })
          .end(`hello ${req.headers['user-agent']}`);
        return;
      case '/big-headers':
        res
          .writeHead(200, {
            'content-type': 'text/plain',
            'content-security-policy': 'a'.repeat(40_000),
          })
          .end('fine');
        return;
      case '/redirect-ok':
        res.writeHead(302, { location: '/ok' }).end();
        return;
      case '/redirect-private':
        res.writeHead(302, { location: 'http://10.0.0.7/admin' }).end();
        return;
      case '/redirect-metadata':
        res.writeHead(301, { location: 'http://169.254.169.254/latest/meta-data/' }).end();
        return;
      case '/redirect-decimal':
        res.writeHead(307, { location: 'http://3232235777/' }).end();
        return;
      case '/redirect-localhost':
        res
          .writeHead(302, {
            location: `http://localhost:${(server.address() as AddressInfo).port}/ok`,
          })
          .end();
        return;
      case '/loop':
        res.writeHead(302, { location: '/loop' }).end();
        return;
      case '/big':
        res.writeHead(200, { 'content-type': 'application/octet-stream' });
        for (let i = 0; i < 64; i++) res.write(Buffer.alloc(16 * 1024, 1));
        res.end();
        return;
      case '/slow':
        setTimeout(() => res.end('late'), 2000);
        return;
      case '/robots.txt':
        res.writeHead(200, { 'content-type': 'text/plain' }).end('User-agent: *\nDisallow: /ok\n');
        return;
      default:
        res.writeHead(404).end();
    }
  });
  await new Promise<void>((r, j) => {
    server.once('error', j);
    server.listen(0, '127.0.0.1', () => r());
  });
  const port = (server.address() as AddressInfo).port;
  base = `http://127.0.0.1:${port}`;
  guard = { allowAddresses: ['127.0.0.1'], allowPorts: [port] };
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((r) => server.close(() => r()));
});

describe('safeFetch', () => {
  it('refuses the local server without the test allowance', async () => {
    await expect(safeFetch(`${base}/ok`)).rejects.toBeInstanceOf(BlockedUrlError);
  });

  it('fetches with our user agent', async () => {
    const r = await safeFetch(`${base}/ok`, { guard });
    expect(r.status).toBe(200);
    expect(r.text()).toMatch(/1pressExplorer/);
  });

  it('accepts responses with headers past the 16 KB Node default', async () => {
    const r = await safeFetch(`${base}/big-headers`, { guard });
    expect(r.status).toBe(200);
    expect(r.text()).toBe('fine');
  });

  it('follows safe redirects and records the chain', async () => {
    const r = await safeFetch(`${base}/redirect-ok`, { guard });
    expect(r.url).toBe(`${base}/ok`);
    expect(r.chain).toEqual([`${base}/redirect-ok`, `${base}/ok`]);
  });

  it.each([
    ['/redirect-private', /10\.0\.0\.7/],
    ['/redirect-metadata', /169\.254\.169\.254/],
    ['/redirect-decimal', /192\.168\.1\.1/],
    ['/redirect-localhost', /internal/],
  ])('refuses a redirect to a private target (%s)', async (path, reason) => {
    // The test allowance covers 127.0.0.1 only, so just the redirect target is refused.
    const err2 = await safeFetch(`${base}${path}`, { guard }).catch((e: unknown) => e);
    expect(err2).toBeInstanceOf(BlockedUrlError);
    expect((err2 as BlockedUrlError).reason).toMatch(reason);
  });

  it('stops after 5 redirects', async () => {
    await expect(safeFetch(`${base}/loop`, { guard })).rejects.toThrow(/more than 5 redirects/);
  });

  it('enforces the size limit while streaming', async () => {
    await expect(safeFetch(`${base}/big`, { guard, maxBytes: 100_000 })).rejects.toBeInstanceOf(
      FetchLimitError,
    );
    const r = await safeFetch(`${base}/big`, { guard, maxBytes: 2_000_000 });
    expect(r.body.length).toBe(64 * 16 * 1024);
  });

  it('enforces the timeout', async () => {
    await expect(safeFetch(`${base}/slow`, { guard, timeoutMs: 300 })).rejects.toThrow(/timed out/);
  });

  it('checks robots.txt when asked', async () => {
    await expect(safeFetch(`${base}/ok`, { guard, robots: true })).rejects.toThrow(/robots/);
    const r = await safeFetch(`${base}/redirect-ok`, { guard, robots: false });
    expect(r.status).toBe(200);
  });
});
