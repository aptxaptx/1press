import { readFile, mkdtemp, rm } from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { capturePage, launchCaptureBrowser, type CaptureBrowser } from '../src/capture/capture';
import { HostRateLimiter } from '../src/net/rate-limit';
import { BlockedUrlError } from '../src/net/url-guard';
import { createLocalStorage, type Storage } from '../src/storage';
import type { CaptureResult } from '../src/types';

const fixture = path.join(import.meta.dirname, 'fixtures', 'page.html');

let server: http.Server;
let base: string;
let dir: string;
let store: Storage;
let cb: CaptureBrowser;
let result: CaptureResult;
const limiter = new HostRateLimiter({ gapMs: 0 });

beforeAll(async () => {
  const html = await readFile(fixture);
  const lazy = await readFile(path.join(import.meta.dirname, 'fixtures', 'lazy.html'));
  server = http.createServer((req, res) => {
    const p = new URL(req.url ?? '/', 'http://x').pathname;
    if (p === '/' || p === '/pricing')
      res.writeHead(200, { 'content-type': 'text/html' }).end(html);
    else if (p === '/lazy') res.writeHead(200, { 'content-type': 'text/html' }).end(lazy);
    else if (p === '/redirect-private')
      res.writeHead(302, { location: 'http://10.255.255.1/pixel.png' }).end();
    else if (p === '/robots.txt')
      res
        .writeHead(200, { 'content-type': 'text/plain' })
        .end('User-agent: *\nDisallow: /private\n');
    else res.writeHead(404).end();
  });
  await new Promise<void>((r, j) => {
    server.once('error', j);
    server.listen(0, '127.0.0.1', () => r());
  });
  const port = (server.address() as AddressInfo).port;
  base = `http://127.0.0.1:${port}`;
  dir = await mkdtemp(path.join(os.tmpdir(), '1press-capture-'));
  store = createLocalStorage(dir, '/media');
  cb = await launchCaptureBrowser({ allowAddresses: ['127.0.0.1'], allowPorts: [port] });
  result = await capturePage(`${base}/pricing`, {
    appSlug: 'fixture',
    browser: cb,
    storage: store,
    limiter,
  });
});

afterAll(async () => {
  await cb?.close();
  server?.closeAllConnections();
  await new Promise<void>((r) => (server ? server.close(() => r()) : r()));
  if (dir) await rm(dir, { recursive: true, force: true });
});

describe('capturePage', () => {
  it('captures 3 viewports x 2 themes', () => {
    expect(result.status).toBe(200);
    expect(result.title).toBe('Fixture pricing');
    expect(result.shots).toHaveLength(6);
    const combos = result.shots.map((s) => `${s.viewport}-${s.theme}`).sort();
    expect(combos).toEqual([
      '1440-dark',
      '1440-light',
      '390-dark',
      '390-light',
      '768-dark',
      '768-light',
    ]);
  });

  it('stores 12 images (full + view per shot) that exist on disk', async () => {
    const images = result.shots.flatMap((s) => [s.full, s.view]);
    expect(new Set(images.map((i) => i.key)).size).toBe(12);
    for (const img of images) {
      expect(await store.exists(img.key)).toBe(true);
      expect(img.blurDataUrl.startsWith('data:image/webp;base64,')).toBe(true);
      expect(Object.keys(img.thumbs).map(Number)).toEqual([320, 640, 1280]);
    }
    for (const s of result.shots) {
      expect(s.view.width).toBe(s.viewport);
      expect(s.full.width).toBe(s.viewport);
      expect(s.full.height).toBeGreaterThan(s.view.height);
      expect(s.full.height).toBeLessThanOrEqual(8000);
    }
  });

  it('records a style sample, outline and links', () => {
    const shot = result.shots.find((s) => s.viewport === 1440 && s.theme === 'light')!;
    const { sample } = shot;
    expect(sample.elements.length).toBeGreaterThan(10);
    expect(sample.viewport).toEqual({ width: 1440, height: 900 });
    expect(sample.headings[0]).toEqual({ level: 1, text: 'Simple pricing' });
    expect(sample.text).toContain('Pick the plan that fits your team.');
    expect(sample.rootVars['--accent']).toBe('#5b45e0');
    const h1 = sample.elements.find((e) => e.tag === 'h1')!;
    expect(h1.fontSize).toBe(40);
    expect(h1.effectiveBackground).toBe('rgb(243, 242, 250)');
    const button = sample.elements.find((e) => e.tag === 'button' && e.text === 'Start free')!;
    expect(button.interactive).toBe(true);
    expect(button.borderRadius).toBeGreaterThan(100);
    expect(sample.elements.some((e) => e.text.includes('We use cookies'))).toBe(false);
    expect(sample.focusVisible).toBe(true);
    expect(shot.outline.tag).toBe('body');
    expect(shot.outline.children.length).toBeGreaterThan(0);
    const nav = shot.links.filter((l) => l.inNav).map((l) => l.text);
    expect(nav).toEqual(expect.arrayContaining(['Home', 'Pricing', 'Docs']));
    expect(shot.links.at(-1)?.href).toBe('https://example.org/docs');
    // SVG links resolve too, without the fragment.
    expect(shot.links.map((l) => l.href)).toContain(`${base}/status`);
  });

  it('detects dark mode', () => {
    expect(result.hasDarkMode).toBe(true);
    const dark = result.shots.find((s) => s.viewport === 1440 && s.theme === 'dark')!;
    expect(dark.sample.elements.find((e) => e.tag === 'h1')?.effectiveBackground).toBe(
      'rgb(20, 19, 42)',
    );
  });

  it('routes the browser through the guard proxy and blocks private sub-requests, including redirects', () => {
    expect(cb.proxy.stats.requests).toBeGreaterThan(0);
    expect(cb.proxy.stats.blocked.some((b) => b.includes('10.255.255.1'))).toBe(true);
    expect(result.timings.blockedRequests).toBeGreaterThan(0);
  });

  it('refuses blocked URLs with a reason', async () => {
    await expect(
      capturePage('http://169.254.169.254/latest/', {
        appSlug: 'x',
        browser: cb,
        storage: store,
        limiter,
      }),
    ).rejects.toThrow(BlockedUrlError);
    await expect(
      capturePage('file:///etc/passwd', { appSlug: 'x', browser: cb, storage: store, limiter }),
    ).rejects.toThrow(/scheme file/);
    await expect(
      capturePage(`${base}/private/x`, { appSlug: 'x', browser: cb, storage: store, limiter }),
    ).rejects.toThrow(/robots/);
  });
});

describe('lazy content and consent overlays', () => {
  it('reveals scroll-triggered content and hides an unknown cookie banner without clicking it', async () => {
    const r = await capturePage(`${base}/lazy`, {
      appSlug: 'fixture',
      browser: cb,
      storage: store,
      limiter,
      viewports: [1440],
      themes: ['light'],
    });
    const text = r.shots[0]!.sample.text;
    expect(text).toContain('Revealed when scrolled into view');
    expect(text).not.toContain('We use cookies');
    expect(text).toContain('Acme'); // the sticky header stays
  }, 60_000);
});
