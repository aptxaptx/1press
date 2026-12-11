import { expect, test } from '@playwright/test';
import { cleanupBrandFixtures, cleanupBrandSystems, seedBrandFixtures } from '../brandFixtures';
import { cleanupMembers, expectNoSeriousA11y, freshMember, signInAs, sql } from '../helpers';

/**
 * Phase 10 gate (P10-05): a founder goes from brief to a working system in under 15 minutes.
 * Brief, picks, generate, refine, ship, brand sheet PDF, logo and export files, and the system
 * becomes the member's active workspace system exactly as MCP get_my_system reads it.
 */
test.describe.configure({ mode: 'serial' });

test.beforeAll(seedBrandFixtures);
test.afterAll(async () => {
  await cleanupBrandSystems();
  await cleanupMembers();
  await cleanupBrandFixtures();
});

test('brief to a working system in under 15 minutes', async ({ page, context }) => {
  test.setTimeout(15 * 60_000);
  const started = Date.now();
  const handle = await freshMember('brand');
  const userId = await signInAs(context, handle);
  const main = page.locator('#main');

  // Start a brand.
  await page.goto('/brand');
  await main.getByRole('button', { name: 'Start a brand' }).click();
  await page.waitForURL(/\/brand\/[0-9a-f-]{36}$/);
  const brandId = page.url().split('/').pop()!;

  // 1. Brief, autosaved.
  await main.getByLabel('Product name').fill('Ledgerly');
  await main.getByLabel('What it does').fill('Bookkeeping for freelancers that files itself.');
  await main.getByLabel('Who it is for').fill('Freelance designers and developers');
  await main.getByLabel('Three words for the feel').fill('calm, precise, friendly');
  await main.getByLabel(/Competitors to avoid/).fill('QuickBooks, Xero');
  await expect(main.getByText('All changes saved').first()).toBeVisible();

  // 2. Five taste picks.
  const boxes = main.locator('#step-2 input[type="checkbox"]');
  expect(await boxes.count()).toBeGreaterThanOrEqual(5);
  for (let i = 0; i < 5; i++) await boxes.nth(i).check();
  await expect(main.getByText('5 of 5 to 10 picked')).toBeVisible();
  await expect(main.getByText('All changes saved').first()).toBeVisible();

  // Drafts survive a reload.
  await page.reload();
  await expect(main.getByLabel('Product name')).toHaveValue('Ledgerly');
  await expect(main.getByText('5 of 5 to 10 picked')).toBeVisible();
  const [stored] = await sql<{ n: number; name: string }[]>`
    select cardinality(taste_pick_ids) as n, brief->>'name' as name from brands where id = ${brandId}`;
  expect(stored).toEqual({ n: 5, name: 'Ledgerly' });

  // 3. Generate (well under 60 seconds).
  const genStart = Date.now();
  await main.getByRole('button', { name: 'Generate brand' }).click();
  await expect(main.getByRole('heading', { name: '4. Refine' })).toBeVisible();
  expect(Date.now() - genStart).toBeLessThan(60_000);
  await expect(main.getByRole('heading', { name: 'Logo concepts' })).toBeVisible();
  await expect(main.locator('#step-4 svg').first()).toBeVisible();

  // 4. Refine: sliders preview live, a part regenerates.
  const accentHex = main
    .locator('#step-4 li', { hasText: /^Accent#/ })
    .first()
    .locator('code');
  const before = await accentHex.textContent();
  await main.locator('#sl-warmCool').fill('100');
  await expect(accentHex).not.toHaveText(before ?? '');
  const typeBefore = await main.locator('#type-h + p').textContent();
  await main.getByRole('button', { name: 'New type' }).click();
  await main.locator('#sl-sharpRound').fill('60');
  await expect(main.locator('#step-4').getByText('All changes saved')).toBeVisible();
  const [refined] = await sql<{ sliders: { warmCool: number }; variants: { type: number } }[]>`
    select sliders, variants from brands where id = ${brandId}`;
  expect(refined!.sliders.warmCool).toBe(1);
  expect(refined!.variants.type).toBe(1);
  expect(typeBefore).toBeTruthy();

  await expectNoSeriousA11y(page);

  // 5. Ship as a private design system.
  await main.getByRole('button', { name: 'Save as design system' }).click();
  await expect(main.getByText(/Saved as Ledgerly v1 \(private\)/)).toBeVisible();

  // Brand sheet PDF, logo files and exports.
  const pdf = await page.request.get(`/brand/${brandId}/sheet.pdf`);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()['content-type']).toContain('application/pdf');
  expect((await pdf.body()).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  const download = page.waitForEvent('download');
  await main.getByRole('link', { name: 'Download brand sheet (PDF)' }).click();
  expect((await download).suggestedFilename()).toMatch(/brand-sheet\.pdf$/);

  const logo = await page.request.get(`/brand/${brandId}/logo/wordmark.svg`);
  expect(logo.status()).toBe(200);
  expect(await logo.text()).toContain('<svg');
  const claude = await page.request.get(`/brand/${brandId}/export/claude-md`);
  expect(claude.status()).toBe(200);
  expect(await claude.text()).toContain('1press');

  // Use in my AI: the system becomes the active workspace system.
  await main.getByRole('button', { name: 'Use in my AI' }).click();
  await expect(main.getByText('Active in your AI')).toBeVisible();

  // Same query as services/mcp repo::get_my_system.
  const [mine] = await sql<
    { name: string; source: string; visibility: string; version: number; accent: string }[]
  >`
    select sy.name, sy.source, sy.visibility, v.version, v.tokens->'color'->'light'->>'accent' as accent
    from systems sy
    join workspaces w on w.active_system_id = sy.id
    join system_versions v on v.id = sy.current_version_id
    where w.user_id = ${userId}
      and (sy.owner_id = ${userId} or (sy.visibility in ('public', 'unlisted') and sy.status = 'published'))`;
  expect(mine).toMatchObject({
    name: 'Ledgerly',
    source: 'brand',
    visibility: 'private',
    version: 1,
  });
  expect(mine!.accent).toMatch(/^#[0-9a-f]{6}$/);
  const [brandRow] = await sql<{ system_id: string; shipped: boolean }[]>`
    select system_id, shipped_at is not null as shipped from brands where id = ${brandId}`;
  expect(brandRow!.shipped).toBe(true);

  // Shipping again after a change publishes version 2 of the same system.
  await main.getByRole('button', { name: 'New palette' }).click();
  await main.getByRole('button', { name: 'Ship a new version' }).click();
  await expect(main.getByText(/Saved as Ledgerly v2 \(private\)/)).toBeVisible();

  const elapsed = Date.now() - started;
  console.log(`phase 10 gate: brief to working system in ${(elapsed / 1000).toFixed(1)} s`);
  expect(elapsed).toBeLessThan(15 * 60_000);
});
