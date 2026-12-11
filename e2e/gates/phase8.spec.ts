import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Phase 8 gate (CLAUDE.md section 34): every tool exports tokens and a prompt, and every
 * Tools and Learn page has zero serious or critical axe issues.
 */

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

async function clipboard(page: Page): Promise<string> {
  return page.evaluate(() => navigator.clipboard.readText());
}

async function expectExports(page: Page, opts: { tokens?: boolean } = {}) {
  const panel = page.getByTestId('export-panel').last();
  await expect(panel).toBeVisible();
  await panel.getByRole('button', { name: 'Copy prompt' }).click();
  const prompt = await clipboard(page);
  expect(prompt.length).toBeGreaterThan(40);
  if (opts.tokens !== false) {
    await panel.getByRole('tab', { name: 'Tokens' }).click();
    const json = await panel.locator('pre').first().innerText();
    expect(() => JSON.parse(json)).not.toThrow();
    expect(Object.keys(JSON.parse(json) as object).length).toBeGreaterThan(0);
  }
}

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(
    serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

const DIRECT = ['color-palette', 'type-scale', 'spacing-radius', 'icon-picker', 'logo-starter'];

for (const id of DIRECT) {
  test(`${id} exports tokens and a prompt`, async ({ page }) => {
    await page.goto(`/tools/${id}`);
    await expectExports(page);
    await expectAccessible(page);
  });
}

test('contrast checker exports tokens and a prompt', async ({ page }) => {
  await page.goto('/tools/contrast-checker');
  await expectExports(page);
  await expectAccessible(page);
});

test('screenshot to tokens exports tokens and a prompt', async ({ page }) => {
  await page.goto('/tools/screenshot-to-tokens');
  await page.getByRole('button', { name: 'Try a sample page' }).click();
  await expect(page.getByTestId('swatches')).toBeVisible();
  await expectExports(page);
  await expectAccessible(page);
});

test('system exporter combines tool parts and exports tokens and a prompt', async ({ page }) => {
  await page.goto('/tools/system-exporter');
  await expect(page.getByTestId('system-empty')).toBeVisible();
  await expectAccessible(page);
  await page.goto('/tools/color-palette');
  await page.getByRole('button', { name: 'Add to my system' }).click();
  await page.goto('/tools/spacing-radius');
  await page.getByRole('button', { name: 'Add to my system' }).click();
  await page.goto('/tools/system-exporter');
  await expect(page.getByTestId('system-parts').getByRole('listitem')).toHaveCount(2);
  await expectExports(page);
  await expectAccessible(page);
});

test('taste DNA opens the DNA card for a domain', async ({ page }) => {
  await page.goto('/tools/taste-dna');
  await expectAccessible(page);
  await page.getByLabel('Website', { exact: true }).fill('https://www.Stripe.com/pricing');
  await page.getByRole('button', { name: 'Read its taste' }).click();
  await expect(page).toHaveURL(/\/dna\/stripe\.com$/);
});

test('taste checker scores pasted code and exports a fix prompt', async ({ page }) => {
  await page.goto('/check');
  await page
    .getByRole('textbox', { name: 'Code to check' })
    .fill(
      '<button style="background: linear-gradient(#f0f, #0ff); font-size: 13px">🚀 Get started</button>',
    );
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await page.getByRole('button', { name: 'Copy fix prompt' }).click();
  expect((await clipboard(page)).length).toBeGreaterThan(40);
  await expectAccessible(page);
});

for (const path of [
  '/tools',
  '/learn',
  '/learn/foundations',
  '/learn/foundations/color',
  '/learn/drills',
  '/glossary',
]) {
  test(`${path} has no serious accessibility issues`, async ({ page }) => {
    await page.goto(path);
    await expectAccessible(page);
  });
}
