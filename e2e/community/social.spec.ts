import { expect, test } from '@playwright/test';
import {
  cleanupE2ePatterns,
  cleanupMembers,
  creatorWithPatterns,
  expectNoSeriousA11y,
  freshMember,
  profileId,
  seedCollectionId,
  signInAs,
  sql,
} from './helpers';

test.afterAll(async () => {
  await cleanupE2ePatterns();
  await cleanupMembers();
});

test('visitors get a sign-in link instead of save and vote', async ({ page }) => {
  await page.goto(`/collections/${await seedCollectionId()}`);
  const save = page
    .locator('#main article')
    .filter({ hasText: 'Calm three-tier pricing' })
    .getByTestId('save-button');
  await expect(save).toHaveAttribute('href', /\/signin\?next=%2Fcollections%2F/);
  await expectNoSeriousA11y(page);
});

test('a member saves and upvotes a pattern, optimistic and persisted', async ({
  page,
  context,
}) => {
  const handle = await freshMember();
  const me = await profileId(handle);
  await signInAs(context, handle);
  await page.goto(`/collections/${await seedCollectionId()}`);
  const tile = page.locator('#main article').filter({ hasText: 'Calm three-tier pricing' });
  const save = tile.getByTestId('save-button');
  const vote = tile.getByTestId('vote-button');
  await expect(save).toHaveAttribute('aria-pressed', 'false');
  const before = Number((await save.locator('span').last().textContent())?.match(/\d+/)?.[0] ?? 0);
  await save.click();
  await expect(save).toHaveAttribute('aria-pressed', 'true');
  await expect(save).toContainText('Saved');
  await expect(save).toContainText(String(before + 1));
  await vote.click();
  await expect(vote).toHaveAttribute('aria-pressed', 'true');
  await expect
    .poll(async () => (await sql`select 1 from saves where user_id = ${me}`).length)
    .toBe(1);
  await expect
    .poll(async () => (await sql`select 1 from votes where user_id = ${me} and value = 1`).length)
    .toBe(1);
  await page.reload();
  await expect(tile.getByTestId('save-button')).toHaveAttribute('aria-pressed', 'true');
  await tile.getByTestId('save-button').click();
  await expect(tile.getByTestId('save-button')).toHaveAttribute('aria-pressed', 'false');
  await expect
    .poll(async () => (await sql`select 1 from saves where user_id = ${me}`).length)
    .toBe(0);
  await expectNoSeriousA11y(page);
});

test('a failed save rolls back and says so', async ({ page, context }) => {
  const handle = await freshMember();
  const me = await profileId(handle);
  await signInAs(context, handle);
  await page.goto(`/collections/${await seedCollectionId()}`);
  const tile = page.locator('#main article').filter({ hasText: 'Quiet metrics dashboard' });
  const save = tile.getByTestId('save-button');
  await expect(save).toHaveAttribute('aria-pressed', 'false');
  // Server actions are POSTs to the page: fail them at the network.
  await page.route('**/collections/**', (route) =>
    route.request().method() === 'POST' ? route.abort('failed') : route.continue(),
  );
  await save.click();
  await expect(tile.getByRole('alert')).toContainText('Could not reach 1press');
  await expect(save).toHaveAttribute('aria-pressed', 'false');
  await expect(save).toContainText('Save');
  expect((await sql`select 1 from saves where user_id = ${me}`).length).toBe(0);
});

test('the feed shows followed creators, newest first, in pages', async ({ page, context }) => {
  const creator = await creatorWithPatterns(13);
  const handle = await freshMember();
  await signInAs(context, handle);

  await page.goto('/feed');
  await expect(page.locator('#main').getByText('You do not follow anyone yet')).toBeVisible();
  await expect(page.locator('#main').getByRole('link', { name: 'Browse creators' })).toBeVisible();

  await sql`insert into follows (user_id, creator_id) values (${await profileId(handle)}, ${creator.id})`;
  await page.goto('/feed');
  const titles = page.locator('#main article').getByText(/^E2E pattern \d+$/);
  await expect(titles).toHaveCount(12);
  await expect(titles.first()).toHaveText('E2E pattern 12');
  await expectNoSeriousA11y(page);
  await page.locator('#main').getByRole('link', { name: 'Older' }).click();
  await expect(page).toHaveURL(/\/feed\?after=/);
  await expect(titles).toHaveCount(1);
  await expect(titles.first()).toHaveText('E2E pattern 0');
  await expect(page.locator('#main').getByRole('link', { name: 'Older' })).toHaveCount(0);
});

test('feed and member pages ask visitors to sign in', async ({ page }) => {
  await page.goto('/feed');
  await expect(page).toHaveURL(/\/signin\?next=%2Ffeed/);
});
