import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const serious = (r: { violations: { impact?: string | null }[] }) =>
  r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');

test('Cmd+K shows results as you type and opens one with the keyboard', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('ControlOrMeta+k');
  const box = page.getByRole('combobox', { name: 'Search 1press' });
  await expect(box).toBeFocused();
  await box.pressSequentially('pricing');
  const options = page.getByRole('option');
  await expect(options.filter({ hasText: /pricing/i }).first()).toBeVisible();
  expect(serious(await new AxeBuilder({ page }).include('[role=dialog]').analyze())).toEqual([]);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/(screens|p|a)\//);
});

test('search API answers under 100 ms on seed data', async ({ request }) => {
  await request.get('/api/search?q=warmup');
  const res = await request.get('/api/search?q=pricing');
  expect(res.ok()).toBe(true);
  const body = await res.json();
  expect(body.results.length).toBeGreaterThan(0);
  expect(body.ms).toBeLessThan(100);
});

test('library filters are URL state and shareable', async ({ page }) => {
  await page.goto('/library', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { level: 1, name: 'Library' })).toBeVisible();
  const cards = page.locator('main article');
  await expect(cards.first()).toBeVisible();
  const before = await cards.count();

  await page.getByRole('combobox', { name: 'Screen type' }).selectOption('pricing');
  await expect(page).toHaveURL(/type=pricing/);
  await expect(page.getByRole('heading', { level: 1, name: 'Pricing screens' })).toBeVisible();
  const after = await cards.count();
  expect(after).toBeGreaterThan(0);
  expect(after).toBeLessThanOrEqual(before);

  // The same URL reproduces the same view.
  const url = page.url();
  const other = await page.context().newPage();
  await other.goto(url);
  await expect(other.getByRole('heading', { level: 1, name: 'Pricing screens' })).toBeVisible();
  await other.close();

  await page.getByRole('link', { name: /Pricing.*remove filter/ }).click();
  await expect(page).not.toHaveURL(/type=pricing/);
  expect(serious(await new AxeBuilder({ page }).analyze())).toEqual([]);
});

test('library has no layout shift while loading', async ({ page }) => {
  await page.goto('/library');
  await page.waitForLoadState('networkidle');
  const cls = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let total = 0;
        new PerformanceObserver((list) => {
          for (const e of list.getEntries() as (PerformanceEntry & {
            value: number;
            hadRecentInput: boolean;
          })[])
            if (!e.hadRecentInput) total += e.value;
        }).observe({ type: 'layout-shift', buffered: true });
        setTimeout(() => resolve(total), 500);
      }),
  );
  expect(cls).toBeLessThan(0.05);
});
