import { test, expect } from '@playwright/test';

/** P5-01 hubs, P5-08 intro slot, and a 390px overflow guard for every main page type. */
const HUBS: [string, RegExp][] = [
  ['/examples/pricing', /Pricing examples/],
  ['/examples/pricing/fintech', /Fintech pricing page examples/],
  ['/ui-elements/hero', /Hero UI examples/],
  ['/flows/type/sign-up', /Sign up flow examples/],
  ['/compare/linear-vs-notion', /Linear vs Notion UI/],
];

for (const [path, h1] of HUBS) {
  test(`${path} renders real items with breadcrumbs and a canonical`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(h1);
    await expect(page.getByRole('navigation', { name: /breadcrumb/i })).toBeVisible();
    await expect(page.locator('main img').first()).toBeVisible();
    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(new URL(canonical!).pathname).toBe(path);
    // No curator intro has been written yet, so none renders (never generated).
    await expect(page.getByTestId('hub-intro')).toHaveCount(0);
  });
}

test('unknown terms are real 404s; reversed compare pairs redirect to one canonical page', async ({
  request,
}) => {
  for (const p of [
    '/examples/other',
    '/examples/not-a-type',
    '/ui-elements/nope',
    '/flows/type/nope',
    '/compare/x-vs-y',
  ])
    expect((await request.get(p)).status(), p).toBe(404);
  const r = await request.get('/compare/notion-vs-linear', { maxRedirects: 0 });
  expect(r.status()).toBe(308);
  expect(r.headers()['location']).toContain('/compare/linear-vs-notion');
});

test('thin hubs are noindex', async ({ page }) => {
  await page.goto('/examples/pricing/dev-tools');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
});

test.describe('no horizontal overflow at 390px', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  for (const path of [
    '/',
    '/library',
    '/p/vercel-pricing-three-panels-lifted-pro',
    '/examples/pricing',
    '/flows/type/sign-up',
    '/compare/linear-vs-notion',
    '/press',
    '/standard',
  ]) {
    test(path, async ({ page }) => {
      await page.goto(path);
      const sw = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(sw).toBeLessThanOrEqual(390);
    });
  }
});
