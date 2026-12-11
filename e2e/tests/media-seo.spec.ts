import { test, expect } from '@playwright/test';

/** P5-05: descriptive alt text on every screenshot and a 1200x628 Open Graph image per page type. */
const PAGES = [
  '/',
  '/library',
  '/p/vercel-pricing-three-panels-lifted-pro',
  '/a/stripe',
  '/examples/pricing',
  '/ui-elements/hero',
  '/flows/type/sign-up',
  '/compare/linear-vs-notion',
];

test('every screenshot has descriptive alt text', async ({ page, request }) => {
  const xml = await (await request.get('/sitemap/screens.xml')).text();
  const screen = new URL(/<loc>([^<]+)<\/loc>/.exec(xml)![1]!).pathname;
  const flowXml = await (await request.get('/sitemap/hubs.xml')).text();
  const flow = [...flowXml.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((m) => new URL(m[1]!).pathname)
    .find((p) => /^\/flows\/[^/]+$/.test(p));
  const bad: string[] = [];
  for (const path of [...PAGES, screen, ...(flow ? [flow] : [])]) {
    await page.goto(path);
    const imgs = await page
      .locator('main img[src*="/media/"]:not([aria-hidden="true"])')
      .evaluateAll((els) =>
        els.map((e) => ({
          src: e.getAttribute('src')!,
          alt: (e.getAttribute('alt') ?? '').trim(),
        })),
      );
    for (const i of imgs)
      if (i.alt.length < 8)
        bad.push(`${path}: "${i.alt}" on ${i.src.split('/').slice(-2).join('/')}`);
  }
  expect(bad).toEqual([]);
});

test('Open Graph images are 1200x628 PNGs on every page type', async ({ page, request }) => {
  for (const path of PAGES) {
    await page.goto(path);
    const og = await page.locator('meta[property="og:image"]').first().getAttribute('content');
    expect(og, path).toBeTruthy();
    expect(
      await page.locator('meta[property="og:image:width"]').first().getAttribute('content'),
    ).toBe('1200');
    const res = await request.get(new URL(og!).pathname + new URL(og!).search);
    expect(res.status(), `${path} -> ${og}`).toBe(200);
    expect(res.headers()['content-type']).toBe('image/png');
    const buf = await res.body();
    expect([buf.readUInt32BE(16), buf.readUInt32BE(20)], path).toEqual([1200, 628]);
  }
});
