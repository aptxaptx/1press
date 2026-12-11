/**
 * Phase 2 gate (section 34): a press returns in under 30 seconds and the share card renders
 * correctly on X (summary_large_image, absolute 1200x628 PNG under 1 MB, title and description).
 * Run with the press lane config: npx playwright test -c press/playwright.config.ts gates/phase2.spec.ts
 */
import { expect, test } from '@playwright/test';
import { closeDb, FIXTURE, pngSize, resetPresses } from '../press/helpers';

test.beforeAll(resetPresses);
test.afterAll(closeDb);

test('phase 2: a press returns in under 30 seconds with a valid X card', async ({
  page,
  request,
}) => {
  const t0 = Date.now();
  await page.goto('/press');
  await page.getByRole('textbox', { name: 'Your app' }).fill(FIXTURE);
  await page.getByText('Linear-inspired').first().click();
  await page.getByRole('button', { name: 'Press', exact: true }).click();
  await page.waitForURL(/\/r\/[0-9a-f-]{36}$/, { timeout: 30_000 });
  await expect(page.getByText('Taste score')).toBeVisible();
  const seconds = (Date.now() - t0) / 1000;
  expect(seconds).toBeLessThan(30);
  test.info().annotations.push({ type: 'press seconds', description: seconds.toFixed(1) });

  const meta = async (sel: string) => (await page.locator(sel).getAttribute('content')) ?? '';
  expect(await meta('meta[name="twitter:card"]')).toBe('summary_large_image');
  expect(await meta('meta[name="twitter:title"]')).not.toBe('');
  expect(await meta('meta[name="twitter:description"]')).not.toBe('');
  const image = await meta('meta[name="twitter:image"]');
  expect(image).toMatch(/^https?:\/\//);
  const res = await request.get(image);
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toBe('image/png');
  const body = await res.body();
  expect(body.length).toBeLessThan(1024 * 1024);
  expect(pngSize(body)).toEqual({ width: 1200, height: 628 });
});
