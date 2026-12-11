import { mkdtemp, rm } from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from '@1press/db';
import { launchCaptureBrowser, type CaptureBrowser } from '../src/capture/capture';
import { HostRateLimiter } from '../src/net/rate-limit';
import { dueApps, keyForUrl, recrawlApp } from '../src/recrawl/recrawl';
import { createLocalStorage, type Storage } from '../src/storage';
import { freshDb } from './db';

const OLD = {
  css: 'body{margin:0;font:16px/1.6 Georgia,serif;background:#ffffff;color:#1c1b3a}nav{padding:16px 32px}main{padding:48px 32px}h1{font-size:40px}.btn{display:inline-block;padding:12px 20px;border-radius:4px;background:#1f6feb;color:#fff}',
  body: '<h1>Plan your work</h1><p>Acme keeps projects on track.</p><a class="btn" href="/pricing">See pricing</a>',
};
const NEW = {
  css: 'body{margin:0;font:15px/1.5 Arial,Helvetica,sans-serif;background:#0b0b10;color:#f2f2f7}nav{padding:24px 64px;border-bottom:1px solid #26262e}main{padding:120px 64px;display:grid;grid-template-columns:1fr 1fr;gap:48px}h1{font-size:64px;line-height:1}.btn{display:inline-block;padding:14px 28px;border-radius:999px;background:#e5484d;color:#fff}.art{height:360px;border-radius:24px;background:#1c1c24}',
  body: '<div><h1>Ship faster together</h1><p>Acme is the system for modern product teams.</p><a class="btn" href="/pricing">Start building</a></div><div class="art"></div>',
};
let design = OLD;
const page = (title: string, body: string) =>
  `<!doctype html><html><head><title>${title}</title><style>${design.css}</style></head><body><nav><a href="/">Acme</a> <a href="/pricing">Pricing</a></nav><main>${body}</main></body></html>`;

let server: http.Server;
let base: string;
let dir: string;
let cb: CaptureBrowser;
let sql: Sql;
let drop: () => Promise<void>;
let store: Storage;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const p = new URL(req.url ?? '/', 'http://x').pathname;
    if (p === '/robots.txt') return void res.writeHead(200).end('User-agent: *\nAllow: /\n');
    const html =
      p === '/'
        ? page('Acme', design.body)
        : p === '/pricing'
          ? page('Pricing - Acme', '<h1>Pricing</h1><p>Pro $10 per month</p>')
          : null;
    if (html) res.writeHead(200, { 'content-type': 'text/html' }).end(html);
    else res.writeHead(404).end();
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as AddressInfo).port;
  base = `http://127.0.0.1:${port}`;
  dir = await mkdtemp(path.join(os.tmpdir(), '1press-recrawl-'));
  store = createLocalStorage(dir, '/media');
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

const app = () => ({
  slug: 'acme',
  name: 'Acme',
  url: `${base}/`,
  description: 'Planning.',
  category: 'productivity',
  platforms: ['web'],
});
const opts = () => ({
  storage: store,
  capture: {
    browser: cb,
    limiter: new HostRateLimiter({ gapMs: 0 }),
    viewports: [1440] as const,
    themes: ['light'] as const,
  },
  sitemaps: false,
  maxPages: 3,
  videoPages: 0,
});

describe('recrawl and redesign watch', () => {
  it('updates screens in place when nothing changed, then keeps history and drafts a post on a redesign', async () => {
    const first = await recrawlApp(sql, app(), opts());
    expect(first.verdict).toBeNull(); // first capture: nothing to compare
    const home = async () =>
      (
        await sql<
          { id: string }[]
        >`select id from public.screens where page_url = ${base} and superseded_at is null`
      )[0]!.id;
    const homeId = await home();
    await sql`insert into public.patterns (slug, screen_id, title, prompt, status) values ('acme-home-hero', ${homeId}, 'Hero', 'p', 'published')`;

    const same = await recrawlApp(sql, app(), opts());
    expect(same.verdict?.redesign).toBe(false);
    expect(same.postId).toBeNull();
    expect(await home()).toBe(homeId);
    const [counts] = await sql<{ versions: number; screens: number; summary: string }[]>`
      select (select count(*)::int from public.app_versions) as versions, (select count(*)::int from public.screens) as screens,
        (select diff_summary from public.app_versions order by captured_at desc limit 1) as summary`;
    expect(counts).toMatchObject({ versions: 2, screens: 2 });
    expect(counts!.summary).toMatch(/^Acme: \d+% visual change, no redesign\.$/);

    design = NEW;
    const changed = await recrawlApp(sql, app(), opts());
    expect(changed.verdict?.redesign).toBe(true);
    expect(changed.historyRows).toBe(2);
    expect(changed.movedPatterns).toBe(1);
    expect(await home()).toBe(homeId); // current row keeps its id, now showing the new design

    const [post] = await sql<
      {
        status: string;
        title: string;
        body: string;
        before_url: string;
        after_url: string;
        from_v: string;
        to_v: string;
      }[]
    >`
      select status, title, body, before_url, after_url, from_version_id as from_v, to_version_id as to_v from public.redesign_posts`;
    expect(post).toMatchObject({ status: 'draft', title: 'Acme has a new design' });
    expect(post!.body).toMatch(/Typefaces: /);
    expect(post!.body).toMatch(/1 curated pattern\(s\) show the previous design/);
    expect(post!.to_v).toBe(changed.explore.versionId);

    const history = await sql<{ id: string; v: string; theme: string }[]>`
      select id, app_version_id as v, theme from public.screens where superseded_at is not null`;
    expect(history).toHaveLength(2);
    expect(new Set(history.map((h) => h.v))).toEqual(new Set([post!.from_v]));
    const [pat] = await sql<
      { screen_id: string }[]
    >`select screen_id from public.patterns where slug = 'acme-home-hero'`;
    expect(history.map((h) => h.id)).toContain(pat!.screen_id);
    expect(keyForUrl(store, post!.after_url)).toMatch(/^screens\/acme\//);
  }, 300_000);

  it('finds apps past their cadence: weekly for top apps, monthly for the rest', async () => {
    await sql`insert into public.apps (slug, name, url, credit_name, credit_url) values ('beta', 'Beta', 'https://beta.test', 'Beta', 'https://beta.test')`;
    await sql`insert into public.app_versions (app_id, captured_at) select id, now() - interval '10 days' from public.apps where slug = 'beta'`;
    await sql`update public.app_versions set captured_at = now() - interval '10 days' where app_id = (select id from public.apps where slug = 'acme')`;
    const now = new Date();
    expect((await dueApps(sql, now, ['acme'])).map((a) => [a.slug, a.isTop])).toEqual([
      ['acme', true],
    ]);
    const later = new Date(now.getTime() + 25 * 86_400_000);
    expect((await dueApps(sql, later, ['acme'])).map((a) => a.slug).sort()).toEqual([
      'acme',
      'beta',
    ]);
  });
});
