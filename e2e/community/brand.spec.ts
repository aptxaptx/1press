import { expect, test } from '@playwright/test';
import { as, userClaims } from '@1press/db';
import { cleanupBrandFixtures, cleanupBrandSystems, seedBrandFixtures } from './brandFixtures';
import { cleanupMembers, expectNoSeriousA11y, freshMember, signInAs, sql } from './helpers';

test.describe.configure({ mode: 'serial' });

test.beforeAll(seedBrandFixtures);
test.afterAll(async () => {
  await cleanupBrandSystems();
  await cleanupMembers();
  await cleanupBrandFixtures();
});

test('visitors are asked to sign in', async ({ page }) => {
  await page.goto('/brand');
  const main = page.locator('#main');
  await expect(main.getByRole('heading', { level: 1, name: 'Brand builder' })).toBeVisible();
  await expect(main.getByRole('link', { name: 'Sign in to start a brand' })).toHaveAttribute(
    'href',
    '/signin?next=%2Fbrand',
  );
  await expectNoSeriousA11y(page);
});

test('another member cannot open, download or read my brand', async ({
  page,
  context,
  browser,
}) => {
  const owner = await freshMember('brandown');
  const ownerId = await signInAs(context, owner);
  await page.goto('/brand');
  await page.locator('#main').getByRole('button', { name: 'Start a brand' }).click();
  await page.waitForURL(/\/brand\/[0-9a-f-]{36}$/);
  const brandId = page.url().split('/').pop()!;
  await page.locator('#main').getByLabel('Product name').fill('Private Co');
  await expect(page.locator('#main').getByText('All changes saved')).toBeVisible();
  await expectNoSeriousA11y(page);

  // The owner's list shows it.
  await page.goto('/brand');
  await expect(page.locator('#main').getByRole('link', { name: /Private Co/ })).toBeVisible();

  const other = await freshMember('brandother');
  const otherId = (await sql<{ id: string }[]>`select id from profiles where handle = ${other}`)[0]!
    .id;
  const ctx = await browser.newContext();
  await signInAs(ctx, other);
  const p2 = await ctx.newPage();
  const res = await p2.goto(`/brand/${brandId}`);
  if (res?.status() !== 404)
    await expect(p2.locator('meta[name="robots"][content*="noindex"]').first()).toHaveAttribute(
      'content',
      /noindex/,
    );
  await expect(p2.locator('#main')).not.toContainText('Private Co');
  await expect(p2.locator('#main').getByRole('heading', { level: 1 })).toHaveText(
    'This page is not here',
  );
  expect((await p2.request.get(`/brand/${brandId}/sheet.pdf`)).status()).toBe(404);
  expect((await p2.request.get(`/brand/${brandId}/logo/wordmark.svg`)).status()).toBe(404);
  expect((await p2.request.get(`/brand/${brandId}/export/css`)).status()).toBe(404);
  await ctx.close();

  // Row-level security: the other member reads nothing and cannot write the row.
  const seen = await as(
    userClaims(otherId),
    (q) => q`select id from brands where id = ${brandId}`,
    sql,
  );
  expect(seen).toHaveLength(0);
  const updated = await as(
    userClaims(otherId),
    (q) => q`update brands set brief = '{"name":"Hijacked"}' where id = ${brandId} returning id`,
    sql,
  );
  expect(updated).toHaveLength(0);
  await expect(
    as(userClaims(otherId), (q) => q`insert into brands (owner_id) values (${ownerId})`, sql),
  ).rejects.toThrow();
  const mine = await as(
    userClaims(ownerId),
    (q) => q`select brief->>'name' as name from brands where id = ${brandId}`,
    sql,
  );
  expect(mine[0]?.name).toBe('Private Co');
});

test('generate waits for a full brief and 5 picks', async ({ page, context }) => {
  const handle = await freshMember('brandval');
  await signInAs(context, handle);
  await page.goto('/brand');
  const main = page.locator('#main');
  await main.getByRole('button', { name: 'Start a brand' }).click();
  await page.waitForURL(/\/brand\/[0-9a-f-]{36}$/);
  await main.getByLabel('Product name').fill('Halfway');
  await main.getByLabel('Three words for the feel').fill('calm precise');
  await main.locator('#step-2 input[type="checkbox"]').first().check();
  await main.getByRole('button', { name: 'Generate brand' }).click();
  const alert = main.getByRole('alert');
  await expect(alert).toContainText('Say what the product does.');
  await expect(alert).toContainText('Pick exactly three words for the feel.');
  await expect(alert).toContainText('Pick at least 5 (1 so far).');
  await expect(main.getByRole('heading', { name: '4. Refine' })).toHaveCount(0);

  // Search narrows the picks.
  await main.getByLabel('Search patterns and systems').fill('E2E Ember');
  await expect(main.locator('#step-2 input[type="checkbox"]')).toHaveCount(1);
  await main.getByRole('button', { name: 'Patterns', exact: true }).click();
  await expect(main.getByText('Nothing matches that search.')).toBeVisible();
});
