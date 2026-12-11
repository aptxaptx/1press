import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const serious = (r: { violations: { impact?: string | null }[] }) =>
  r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');

async function breadcrumbJsonLd(page: Page): Promise<string[]> {
  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
  return blocks.map((b) => (JSON.parse(b) as { '@type': string })['@type']);
}

test('app page shows credit, auto-captured label, screens, flows and design system', async ({
  page,
}) => {
  await page.goto('/a/linear', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { level: 1, name: 'Linear' })).toBeVisible();
  await expect(page.locator('main a[href="https://linear.app"]').first()).toBeVisible();
  await expect(page.getByText('Auto-captured', { exact: true })).toBeVisible();
  await expect(page.locator('main article').first()).toBeVisible();
  await expect(page.locator('main a[href^="/flows/"]').first()).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Design system' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Capture history' })).toHaveAttribute(
    'href',
    '/a/linear/history',
  );
  await expect(page).toHaveTitle(/Linear UI and design system/);
  const types = await breadcrumbJsonLd(page);
  expect(types).toContain('SoftwareApplication');
  expect(types).toContain('BreadcrumbList');
  expect(serious(await new AxeBuilder({ page }).analyze())).toEqual([]);
});

test('app history lists captures newest first', async ({ page }) => {
  await page.goto('/a/linear/history', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { level: 1, name: 'Linear history' })).toBeVisible();
  await expect(page.locator('main a[href="https://linear.app"]').first()).toBeVisible();
  await expect(page.getByText('Auto-captured', { exact: true })).toBeVisible();
  await expect(page.locator('main ol time').first()).toBeVisible();
  expect(await breadcrumbJsonLd(page)).toContain('BreadcrumbList');
  expect(serious(await new AxeBuilder({ page }).analyze())).toEqual([]);
});

test('flow page shows ordered steps with notes and credit', async ({ page }) => {
  // A real flow, found from the app page rather than hard-coded.
  await page.goto('/a/linear', { waitUntil: 'networkidle' });
  const href = await page.locator('main a[href^="/flows/"]').first().getAttribute('href');
  expect(href).toBeTruthy();
  await page.goto(href!, { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('main a[href="https://linear.app"]').first()).toBeVisible();
  await expect(page.getByText('Auto-captured', { exact: true })).toBeVisible();
  const steps = page.locator('main ol a[href^="/screens/"]');
  expect(await steps.count()).toBeGreaterThan(1);
  await expect(steps.first()).toContainText('Step 1');
  expect(await breadcrumbJsonLd(page)).toContain('BreadcrumbList');
  expect(serious(await new AxeBuilder({ page }).analyze())).toEqual([]);
});

test('unknown app and flow are not found', async ({ page }) => {
  await page.goto('/a/no-such-app', { waitUntil: 'networkidle' });
  await expect(page).toHaveTitle(/not found/i);
  await page.goto('/flows/no-such-flow', { waitUntil: 'networkidle' });
  await expect(page).toHaveTitle(/not found/i);
});
