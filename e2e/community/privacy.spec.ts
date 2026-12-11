import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import {
  cleanupMembers,
  expectNoSeriousA11y,
  freshMember,
  profileId,
  signInAs,
  sql,
} from './helpers';

test.afterAll(cleanupMembers);

test('export my data downloads my rows as JSON', async ({ page, context }) => {
  const handle = await freshMember();
  const me = await profileId(handle);
  await sql`insert into saves (user_id, item_type, item_id) select ${me}, 'pattern', id from patterns where slug = 'one-step-welcome'`;
  await signInAs(context, handle);
  await page.goto('/me/privacy');
  await expectNoSeriousA11y(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#main').getByRole('link', { name: 'Download my data' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(
    new RegExp(`^1press-data-${handle}-\\d{4}-\\d{2}-\\d{2}\\.json$`),
  );
  const data = JSON.parse(await readFile((await download.path())!, 'utf8'));
  expect(data.email).toBe(`${handle}@e2e.1press.dev`);
  expect(data.profile.handle).toBe(handle);
  expect(data.saves).toHaveLength(1);
  expect(JSON.stringify(data)).not.toMatch(/key_hash|secret/);
});

test('export needs a session', async ({ request }) => {
  const res = await request.get('/me/privacy/export');
  expect(res.status()).toBe(401);
});

test('delete my account needs the handle typed, then removes everything', async ({
  page,
  context,
}) => {
  const handle = await freshMember();
  const me = await profileId(handle);
  await sql`insert into collections (owner_id, title) values (${me}, 'Mine')`;
  await signInAs(context, handle);
  await page.goto('/me/privacy');
  const main = page.locator('#main');
  const button = main.getByRole('button', { name: 'Delete my account' });
  await expect(button).toBeDisabled();
  await main.getByLabel(`Type ${handle} to confirm`).fill('wrong');
  await expect(button).toBeDisabled();
  await main.getByLabel(`Type ${handle} to confirm`).fill(handle);
  await button.click();
  await expect(page).toHaveURL(/\/\?account=deleted$/);
  expect((await sql`select 1 from profiles where id = ${me}`).length).toBe(0);
  expect((await sql`select 1 from auth.users where id = ${me}`).length).toBe(0);
  expect((await sql`select 1 from collections where owner_id = ${me}`).length).toBe(0);
  const cookies = await context.cookies();
  expect(cookies.find((c) => c.name === 'op_lane_session')).toBeUndefined();
});

test('analytics can be turned off on this device without other cookies', async ({
  page,
  context,
}) => {
  const handle = await freshMember();
  await signInAs(context, handle);
  await page.goto('/me/privacy');
  await page.locator('#main').getByRole('button', { name: 'Turn analytics off' }).click();
  await expect(page.locator('#main').getByText('Analytics are off on this device.')).toBeVisible();
  const names = (await context.cookies()).map((c) => c.name);
  expect(names.filter((n) => /^ph_|posthog|^_ga|^_gid/.test(n))).toEqual([]);
  expect((await context.cookies()).find((c) => c.name === 'op_analytics')?.value).toBe('off');
});

test('guidelines and the featuring log render', async ({ page }) => {
  await page.goto('/guidelines');
  const main = page.locator('#main');
  await expect(main.getByRole('heading', { level: 2, name: 'Code of conduct' })).toBeVisible();
  await expect(main.getByRole('heading', { level: 2, name: 'Credit disputes' })).toBeVisible();
  await expectNoSeriousA11y(page);
  await page.goto('/featuring-log');
  await expect(main.getByRole('heading', { level: 1, name: 'Featuring log' })).toBeVisible();
  await expectNoSeriousA11y(page);
});
