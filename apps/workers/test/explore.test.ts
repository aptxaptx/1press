import { mkdtemp, rm } from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from '@1press/db';
import { launchCaptureBrowser, type CaptureBrowser } from '../src/capture/capture';
import { HostRateLimiter } from '../src/net/rate-limit';
import { findFfmpeg } from '../src/capture/interactions';
import { exploreApp } from '../src/pipeline/explore';
import { createLocalStorage } from '../src/storage';
import { freshDb } from './db';

const css = `:root{--bg:#fff;--ink:#1c1b3a;--accent:#5b45e0}@media (prefers-color-scheme:dark){:root{--bg:#14132a;--ink:#eeedf9}}
body{margin:0;font:16px/1.6 system-ui;background:var(--bg);color:var(--ink)}nav{display:flex;gap:16px;padding:16px 32px}
main{padding:32px}h1{font-size:40px;line-height:1.1}.btn{display:inline-block;padding:12px 20px;border-radius:999px;background:var(--accent);color:#fff}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}.card{border:1px solid #e3e1f0;border-radius:16px;padding:24px;min-height:200px}footer{padding:32px}`;
const shell = (title: string, body: string) =>
  `<!doctype html><html><head><title>${title}</title><style>${css}</style></head><body><nav><a href="/">Acme</a><a href="/pricing">Pricing</a><a href="/features">Features</a><a href="/product">Product</a><a href="/signup" class="btn">Sign up</a></nav><main>${body}</main><footer><a href="/terms">Terms</a></footer></body></html>`;
const PAGES: Record<string, string> = {
  '/': shell(
    'Acme: plan work',
    '<h1>Plan your work</h1><p>Acme keeps projects on track.</p><a class="btn" href="/signup">Start free</a>',
  ),
  '/pricing': shell(
    'Pricing - Acme',
    '<h1>Pricing</h1><p>Monthly or yearly billing.</p><details><summary>Can I switch plans later?</summary><p>Yes, any time.</p></details><div class="cards"><div class="card"><h2>Free</h2><p>$0 per month</p></div><div class="card"><h2>Pro</h2><p>$10 per month</p><a class="btn" href="/signup">Choose Pro</a></div><div class="card"><h2>Team</h2><p>$20 per month</p></div></div>',
  ),
  '/features': shell('Features - Acme', '<h1>Features</h1><p>Boards, docs and cycles.</p>'),
  // Same page under another path: must be skipped as a near-duplicate.
  '/product': shell('Features - Acme', '<h1>Features</h1><p>Boards, docs and cycles.</p>'),
  '/signup': shell(
    'Sign up - Acme',
    '<h1>Create your account</h1><form><label>Email <input type="email"></label><label>Password <input type="password"></label><button class="btn">Sign up</button></form>',
  ),
};

let server: http.Server;
let base: string;
let dir: string;
let cb: CaptureBrowser;
let sql: Sql;
let drop: () => Promise<void>;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const p = new URL(req.url ?? '/', 'http://x').pathname;
    if (p === '/robots.txt')
      return void res
        .writeHead(200, { 'content-type': 'text/plain' })
        .end('User-agent: *\nAllow: /\n');
    const html = PAGES[p];
    if (html) res.writeHead(200, { 'content-type': 'text/html' }).end(html);
    else res.writeHead(404).end('not found');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as AddressInfo).port;
  base = `http://127.0.0.1:${port}`;
  dir = await mkdtemp(path.join(os.tmpdir(), '1press-explore-'));
  cb = await launchCaptureBrowser({ allowAddresses: ['127.0.0.1'], allowPorts: [port] });
  ({ sql, drop } = await freshDb());
}, 120_000);

afterAll(async () => {
  await cb?.close();
  server?.closeAllConnections();
  await new Promise<void>((r) => server.close(() => r()));
  await drop?.();
  if (dir) await rm(dir, { recursive: true, force: true });
});

describe('exploreApp', () => {
  it('maps, captures, tags, scores and publishes an app with a flow', async () => {
    const report = await exploreApp(
      sql,
      {
        slug: 'acme',
        name: 'Acme',
        url: `${base}/`,
        description: 'Project planning.',
        category: 'productivity',
        platforms: ['web'],
      },
      {
        storage: createLocalStorage(dir, '/media'),
        capture: { browser: cb, limiter: new HostRateLimiter({ gapMs: 0 }) },
        sitemaps: false,
        maxPages: 6,
      },
    );
    expect(
      report.pages
        .filter((p) => p.ok)
        .map((p) => new URL(p.url).pathname)
        .sort(),
    ).toEqual(['/', '/features', '/pricing', '/signup']);
    expect(report.pages.find((p) => p.url.endsWith('/product'))?.error).toMatch(
      /^near-duplicate of .*\/features$/,
    );
    // 4 pages x 3 viewports x 2 themes (the fixture honours dark mode).
    expect(report.screens).toBe(24);
    expect(report.flows).toBeGreaterThanOrEqual(1);

    const screens = await sql<
      {
        screen_type: string;
        taste_score: number;
        alt_text: string;
        t: number | null;
        i: number | null;
      }[]
    >`
      select screen_type, taste_score, alt_text, vector_dims(text_embedding) as t, vector_dims(image_embedding) as i
      from public.screens where viewport = 1440 and theme = 'light' order by page_url`;
    expect(screens.map((s) => s.screen_type).sort()).toEqual([
      'features',
      'home',
      'pricing',
      'sign-up',
    ]);
    for (const s of screens) {
      expect(s.taste_score).toBeGreaterThan(0);
      expect(s.alt_text).toMatch(/Acme/);
      if (report.embeddings) expect([s.t, s.i]).toEqual([384, 512]);
    }
    const [flow] = await sql<
      { flow_type: string; n: number }[]
    >`select flow_type, cardinality(screen_ids) as n from public.flows`;
    expect(flow).toMatchObject({ flow_type: 'sign-up', n: 3 });
    const [v] = await sql<
      { ds: { palette: { role: string; hex: string }[] } }[]
    >`select design_system as ds from public.app_versions`;
    const scored = await sql<
      { viewport: number; theme: string; route: string; avg: number | null; model: string | null }[]
    >`
      select viewport, theme, score_route as route, rubric_avg as avg, rubric_model as model from public.screens`;
    for (const r of scored) {
      expect(['reference', 'library', 'candidate']).toContain(r.route);
      if (r.viewport === 1440 && r.theme === 'light')
        expect(r).toMatchObject({ model: 'heuristic' });
      else expect([r.avg, r.route === 'candidate']).toEqual([null, false]);
    }
    expect(Object.values(report.routes).reduce((a, b) => a + b, 0)).toBe(report.screens);
    const crops = await sql<{ element_type: string; image_url: string }[]>`
      select element_type, image_url from public.element_crops order by element_type`;
    expect(report.crops).toBe(crops.length);
    const types = new Set(crops.map((c) => c.element_type));
    for (const t of ['navbar', 'footer', 'plan-card', 'form']) expect(types).toContain(t);
    expect(crops.filter((c) => c.element_type === 'plan-card')).toHaveLength(3);
    if (await findFfmpeg()) {
      expect(report.videos).toBeGreaterThan(0);
      const vids = await sql<{ kind: string; page_url: string }[]>`
        select v.kind, s.page_url from public.screen_videos v join public.screens s on s.id = v.screen_id`;
      expect(vids).toContainEqual({ kind: 'accordion', page_url: `${base}/pricing` });
    }
    expect(v!.ds.palette.find((p) => p.role === 'accent')?.hex).toBe('#5b45e0');
  }, 300_000);
});
