import { mkdtemp, rm, stat } from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { launchCaptureBrowser, type CaptureBrowser } from '../src/capture/capture';
import {
  findFfmpeg,
  isSafeCandidate,
  pickInteractions,
  probeSeconds,
  recordInteractions,
  VIDEO_LIMITS,
  type RawCandidate,
} from '../src/capture/interactions';
import { createLocalStorage } from '../src/storage';

const cand = (p: Partial<RawCandidate>): RawCandidate => ({
  index: 0,
  kind: 'toggle',
  tag: 'button',
  text: 'Yearly',
  href: null,
  type: 'button',
  inForm: false,
  y: 100,
  w: 80,
  h: 32,
  ...p,
});

describe('interaction targets', () => {
  it('refuses anything that can navigate, submit, buy or sign in', () => {
    expect(isSafeCandidate(cand({}))).toBe(true);
    expect(isSafeCandidate(cand({ href: '/pricing' }))).toBe(false);
    expect(isSafeCandidate(cand({ href: '#plans' }))).toBe(true);
    expect(isSafeCandidate(cand({ type: 'submit' }))).toBe(false);
    expect(isSafeCandidate(cand({ inForm: true, type: null }))).toBe(false);
    for (const t of ['Buy now', 'Sign up', 'Log in', 'Get started', 'Delete', 'Subscribe'])
      expect(isSafeCandidate(cand({ text: t }))).toBe(false);
    expect(isSafeCandidate(cand({ w: 8 }))).toBe(false);
    expect(isSafeCandidate(cand({ h: 600 }))).toBe(false);
    expect(isSafeCandidate(cand({ w: 1240 }))).toBe(true);
    expect(
      isSafeCandidate(cand({ kind: 'accordion', tag: 'summary', text: 'Can I cancel?' })),
    ).toBe(true);
  });
  it('picks one safe target per kind, top first, capped', () => {
    const picked = pickInteractions([
      cand({ index: 1, kind: 'accordion', y: 900 }),
      cand({ index: 2, kind: 'toggle', y: 500 }),
      cand({ index: 3, kind: 'toggle', y: 200 }),
      cand({ index: 4, kind: 'tabs', text: 'Buy' }),
      cand({ index: 5, kind: 'menu', y: 10 }),
    ]);
    expect(picked.map((c) => c.index)).toEqual([3, 5, 1]);
    expect(
      pickInteractions([cand({ index: 1 }), cand({ index: 2, kind: 'tabs' })], 1),
    ).toHaveLength(1);
  });
});

const PAGE = `<!doctype html><html><head><title>Pricing</title><style>
body{margin:0;font:16px/1.6 system-ui;color:#1c1b3a}main{padding:48px;max-width:960px;margin:auto}
.sw{width:56px;height:32px;border-radius:16px;background:#ccc;border:0;position:relative;transition:background .2s}
.sw[aria-checked=true]{background:#5b45e0}.sw::after{content:'';position:absolute;top:4px;left:4px;width:24px;height:24px;border-radius:50%;background:#fff;transition:left .2s}
.sw[aria-checked=true]::after{left:28px}[role=tab]{padding:8px 16px}[aria-selected=true]{border-bottom:2px solid #5b45e0}
</style></head><body><main>
<h1>Pricing</h1>
<label>Billed yearly <button class="sw" role="switch" aria-checked="false" onclick="this.setAttribute('aria-checked', this.getAttribute('aria-checked') === 'true' ? 'false' : 'true'); document.getElementById('p').textContent = this.getAttribute('aria-checked') === 'true' ? '$8' : '$10'">.</button></label>
<p>Pro <strong id="p">$10</strong> per month</p>
<button onclick="fetch('/bought')">Buy now</button> <a href="/elsewhere">Compare plans</a>
<div role="tablist"><button role="tab" aria-selected="true">Teams</button><button role="tab" aria-selected="false" onclick="this.parentNode.querySelectorAll('[role=tab]').forEach(t => t.setAttribute('aria-selected', String(t === this)))">Enterprise</button></div>
<details><summary>Can I cancel any time?</summary><p>Yes. Plans renew monthly and you can stop before the next cycle.</p></details>
</main></body></html>`;

let server: http.Server;
let base: string;
let dir: string;
let cb: CaptureBrowser;
const hits: string[] = [];

beforeAll(async () => {
  server = http.createServer((req, res) => {
    hits.push(req.url ?? '');
    if (req.url === '/robots.txt') return void res.writeHead(200).end('User-agent: *\nAllow: /\n');
    if (req.url === '/pricing')
      return void res.writeHead(200, { 'content-type': 'text/html' }).end(PAGE);
    res.writeHead(404).end();
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as AddressInfo).port;
  base = `http://127.0.0.1:${port}`;
  dir = await mkdtemp(path.join(os.tmpdir(), '1press-ix-test-'));
  cb = await launchCaptureBrowser({ allowAddresses: ['127.0.0.1'], allowPorts: [port] });
}, 60_000);

afterAll(async () => {
  await cb?.close();
  server?.closeAllConnections();
  await new Promise<void>((r) => server.close(() => r()));
  if (dir) await rm(dir, { recursive: true, force: true });
});

describe('recordInteractions', () => {
  it('records toggle, tabs and accordion clips within the size and length limits, never clicking Buy', async (ctx) => {
    const ffmpeg = await findFfmpeg();
    if (!ffmpeg) return ctx.skip();
    const clips = await recordInteractions(`${base}/pricing`, {
      keyBase: 'screens/acme/test',
      storage: createLocalStorage(dir, '/media'),
      browser: cb,
    });
    expect(clips.map((c) => c.kind)).toEqual(['toggle', 'tabs', 'accordion']);
    for (const c of clips) {
      const mp4 = path.join(dir, c.mp4.replace('/media/', ''));
      const webm = path.join(dir, c.webm.replace('/media/', ''));
      expect((await stat(mp4)).size).toBeLessThanOrEqual(VIDEO_LIMITS.maxBytes);
      expect((await stat(webm)).size).toBeLessThanOrEqual(VIDEO_LIMITS.maxBytes);
      expect(await probeSeconds(ffmpeg, mp4)).toBeLessThan(VIDEO_LIMITS.maxSeconds);
      expect((await stat(path.join(dir, c.poster.replace('/media/', '')))).size).toBeGreaterThan(0);
    }
    expect(hits).not.toContain('/bought');
    expect(hits).not.toContain('/elsewhere');
  }, 120_000);
});
