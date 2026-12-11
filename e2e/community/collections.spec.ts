import { expect, test } from '@playwright/test';
import {
  cleanupMembers,
  expectNoSeriousA11y,
  freshMember,
  profileId,
  seedCollectionId,
  signInAs,
  sql,
} from './helpers';

test.afterAll(cleanupMembers);

async function order(collectionId: string) {
  const rows = await sql<{ title: string }[]>`
    select p.title from collection_items i join patterns p on p.id = i.item_id
    where i.collection_id = ${collectionId} order by i.position`;
  return rows.map((r) => r.title);
}

test('public collections list and page render', async ({ page }) => {
  await page.goto('/collections');
  await expect(
    page.locator('#main').getByRole('heading', { level: 1, name: 'Collections' }),
  ).toBeVisible();
  await page
    .locator('#main')
    .getByRole('link', { name: /Calm product screens/ })
    .click();
  await expect(
    page.locator('#main').getByRole('heading', { level: 1, name: 'Calm product screens' }),
  ).toBeVisible();
  await expect(page.locator('#main article')).toHaveCount(4);
  await expectNoSeriousA11y(page);
});

test('create, collect, reorder by keyboard, share and delete', async ({ browser }) => {
  const handle = await freshMember();
  const me = await profileId(handle);
  const ctx = await browser.newContext();
  await signInAs(ctx, handle);
  const page = await ctx.newPage();
  const main = page.locator('#main');

  // Create a private collection.
  await page.goto('/me/collections');
  await expectNoSeriousA11y(page);
  await main.getByLabel('Title').fill('Pricing ideas');
  await main.getByRole('button', { name: 'Create collection' }).click();
  await expect(page).toHaveURL(/\/collections\/[0-9a-f-]{36}$/);
  const id = page.url().split('/').pop()!;
  await expect(main.getByText('This collection is empty')).toBeVisible();

  // Collect three patterns from Mira's public collection.
  await page.goto(`/collections/${await seedCollectionId()}`);
  for (const title of ['Calm three-tier pricing', 'Quiet metrics dashboard', 'One-step welcome']) {
    const tile = main.locator('article').filter({ hasText: title });
    await tile.getByTestId('collect-button').click();
    await tile.getByRole('button', { name: /Pricing ideas/ }).click();
    await expect(tile.getByRole('button', { name: /Pricing ideas/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await tile.getByTestId('collect-button').click();
  }
  await expect
    .poll(() => order(id))
    .toEqual(['Calm three-tier pricing', 'Quiet metrics dashboard', 'One-step welcome']);

  // Reorder: a button, then Alt+Arrow on a focused row.
  await page.goto(`/collections/${id}`);
  const rows = main.getByTestId('collection-row');
  await expect(rows).toHaveCount(3);
  await expectNoSeriousA11y(page);
  await main.getByRole('button', { name: 'Move One-step welcome up' }).click();
  await expect(rows.nth(1)).toContainText('One-step welcome');
  await expect
    .poll(() => order(id))
    .toEqual(['Calm three-tier pricing', 'One-step welcome', 'Quiet metrics dashboard']);
  await rows.nth(0).getByRole('link', { name: 'Calm three-tier pricing' }).focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(rows.nth(1)).toContainText('Calm three-tier pricing');
  await expect(
    main.getByRole('status').filter({ hasText: 'moved to position 2 of 3' }),
  ).toHaveCount(1);
  await page.keyboard.press('Alt+ArrowDown');
  await expect
    .poll(() => order(id))
    .toEqual(['One-step welcome', 'Quiet metrics dashboard', 'Calm three-tier pricing']);
  await page.reload();
  await expect(rows.nth(2)).toContainText('Calm three-tier pricing');

  // Remove one.
  await main.getByRole('button', { name: 'Remove Quiet metrics dashboard' }).click();
  await expect.poll(() => order(id)).toEqual(['One-step welcome', 'Calm three-tier pricing']);

  // Private: others get a 404. Public: listed and readable.
  const other = await browser.newContext();
  await signInAs(other, 'lee');
  const po = await other.newPage();
  await po.goto(`/collections/${id}`);
  await expect(
    po.locator('#main').getByRole('heading', { level: 1, name: 'Pricing ideas' }),
  ).toHaveCount(0);
  await main.getByLabel('Anyone with the link, listed on /collections').check();
  await main.getByRole('button', { name: 'Save changes' }).click();
  await expect(main.getByText('Saved.')).toBeVisible();
  await po.goto(`/collections/${id}`);
  await expect(
    po.locator('#main').getByRole('heading', { level: 1, name: 'Pricing ideas' }),
  ).toBeVisible();
  await expect(po.locator('#main').getByTestId('collection-row')).toHaveCount(0);
  await expect(po.locator('#main article').filter({ hasText: 'One-step welcome' })).toBeVisible();

  // Delete.
  await main.getByRole('button', { name: 'Delete collection' }).click();
  await main.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page).toHaveURL(/\/me\/collections$/);
  expect((await sql`select 1 from collections where owner_id = ${me}`).length).toBe(0);
  await ctx.close();
  await other.close();
});
