import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('home shows the press field, featured patterns and trending screens', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { level: 1, name: 'Taste, in one press.' })).toBeVisible();
  await expect(page.getByLabel(/Press your own app/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Featured this week' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Trending screens' })).toBeVisible();
  await expect(page.locator('a[href^="/p/"]').first()).toBeVisible();
  const serious = (await new AxeBuilder({ page }).analyze()).violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(serious).toEqual([]);
});

test('the press field leads to /press with the URL', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.getByLabel(/Press your own app/).fill('https://example.com');
  await page.getByRole('main').getByRole('button', { name: 'Press my app' }).click();
  await expect(page).toHaveURL(/\/press\?url=https%3A%2F%2Fexample\.com/);
});

test('value is visible above the fold at 390px', async ({ page }) => {
  // 43a hero (owner-approved): Browse and Press my app are the first actions; the press field sits lower.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/', { waitUntil: 'networkidle' });
  for (const name of ['Browse for free', 'Press my app']) {
    const box = await page.getByRole('main').getByRole('link', { name }).first().boundingBox();
    expect(box!.y + box!.height).toBeLessThan(844);
  }
});
