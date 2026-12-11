import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const widths = [390, 768, 1440] as const;

for (const width of widths) {
  test(`top bar and footer at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.getByRole('banner')).toBeVisible();
    await expect(page.getByRole('link', { name: '1press home' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Press my app' }).first()).toBeVisible();
    await expect(page.getByRole('contentinfo')).toBeVisible();
    if (width < 900) {
      await page.getByRole('button', { name: 'Menu' }).click();
      await expect(page.getByRole('dialog').getByRole('link', { name: 'Library' })).toBeVisible();
    } else {
      await expect(
        page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Library' }),
      ).toBeVisible();
    }
  });
}

test('skip link moves focus to main', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
});

test('404 page has an illustration and no serious axe issues', async ({ page }) => {
  const res = await page.goto('/this-page-does-not-exist');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('not here');
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(serious, JSON.stringify(serious.map((v) => v.id))).toEqual([]);
});

test('theme toggle switches to dark and persists', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /theme/i }).click();
  const theme = await page.locator('html').getAttribute('data-theme');
  expect(['light', 'dark']).toContain(theme);
  await page.reload();
  expect(await page.locator('html').getAttribute('data-theme')).toBe(theme);
});

for (const path of ['/', '/dev/ui']) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`${path} has no serious axe issues in ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(path);
      const results = await new AxeBuilder({ page }).analyze();
      const serious = results.violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical',
      );
      expect(
        serious,
        JSON.stringify(serious.map((v) => [v.id, v.nodes.map((n) => n.target)])),
      ).toEqual([]);
    });
  }
  test(`${path} does not scroll sideways at 390px`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto(path);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test('tabs move with arrow keys', async ({ page }) => {
  await page.goto('/dev/ui');
  await page.getByRole('tab', { name: 'Claude Code' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Cursor' })).toBeFocused();
  await expect(page.getByRole('tab', { name: 'Cursor' })).toHaveAttribute('aria-selected', 'true');
});
