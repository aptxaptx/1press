import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { execFileSync } from 'node:child_process';

/** P1-32: info pages render, pass axe, the takedown form files a request, and links resolve. */
const DB = process.env.E2E_DATABASE_URL ?? 'postgres://postgres@127.0.0.1:54322/onepress';
const psql = (sql: string) => execFileSync('psql', [DB, '-Atc', sql]).toString().trim();

const PAGES: [string, string][] = [
  ['/standard', 'The taste standard'],
  ['/about', 'About 1press'],
  ['/guidelines', 'Community guidelines'],
  ['/terms', 'Terms of use'],
  ['/privacy', 'Privacy policy'],
  ['/takedown', 'Takedown and credit requests'],
  ['/status', 'Status'],
];

for (const [path, h1] of PAGES) {
  test(`${path} renders with no serious accessibility issues`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1, name: h1 })).toBeVisible();
    const axe = await new AxeBuilder({ page }).analyze();
    const serious = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious.map((v) => v.id)).toEqual([]);
  });
}

test('takedown form validates and files a request only admins can read', async ({ page }) => {
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  await page.goto('/takedown');
  await page.getByLabel('Your email').fill(`owner-${stamp}@example.com`);
  await page.getByLabel('1press link').fill('https://1press.com/a/acme');
  await page.getByLabel(/What is yours/).fill('short');
  await page.getByLabel(/I confirm/).check();
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'briefly' })).toBeVisible();
  await page.getByLabel(/What is yours/).fill('These are our screens. Please credit Acme Inc.');
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByRole('main').getByRole('status')).toContainText('within 48 hours');
  expect(
    psql(`select count(*) from takedown_requests where contact = 'owner-${stamp}@example.com'`),
  ).toBe('1');
});

test('the status page lists each part of the system', async ({ page }) => {
  await page.goto('/status');
  for (const name of ['Website', 'Database', 'Search, API and MCP'])
    await expect(page.getByText(name, { exact: true })).toBeVisible();
});

/**
 * Routes the mcp lane built on lane/mcp (P7-03 to P7-06) that are waiting for a merge main's
 * sandbox cannot do (docs/lanes/requests.md). Remove once lane/mcp is merged.
 */
const PENDING_MERGE = new Set(['/docs/mcp', '/docs/api', '/docs/cli']);
/** Apps the parallel curate test creates and deletes while this crawl runs. */
const IN_FLIGHT = /\/e2e-[a-z0-9]+-example\b/;

test('internal links from the home page, footer and info pages resolve', async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  const seen = new Set<string>();
  for (const start of ['/', ...PAGES.map(([p]) => p)]) {
    await page.goto(start);
    const hrefs = await page
      .locator('a[href^="/"]')
      .evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute('href')!));
    for (const h of hrefs) seen.add(h.split('#')[0]!.split('?')[0]!);
  }
  const broken: string[] = [];
  for (const href of [...seen]
    .filter((h) => h && !PENDING_MERGE.has(h) && !IN_FLIGHT.test(h))
    .sort()) {
    const res = await request.get(href, { maxRedirects: 5 });
    if (res.status() >= 400) broken.push(`${href} ${res.status()}`);
  }
  expect(broken).toEqual([]);
});
