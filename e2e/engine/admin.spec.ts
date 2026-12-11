import { expect, test } from '@playwright/test';
import { as, userClaims } from '@1press/db';
import {
  cleanupUsers,
  expectNoSeriousA11y,
  makeUser,
  signInAs,
  sql,
  type TestUser,
} from './helpers';

let admin: TestUser;
let curator: TestUser;
let member: TestUser;

test.beforeAll(async () => {
  admin = await makeUser('adm', 'admin');
  curator = await makeUser('cur', 'curator');
  member = await makeUser('mem', 'member');
});

test.afterAll(async () => {
  await sql`delete from gold_labels where labeled_by in (${admin.id}, ${curator.id})`;
  await cleanupUsers();
  await sql.end();
});

test('signed-out visitors are sent to sign in', async ({ page }) => {
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/signin\?next=%2Fadmin/);
});

test('members and curators get a 404 on /admin', async ({ context, page }) => {
  await signInAs(context, member);
  const r1 = await page.goto('/admin');
  expect(r1?.status()).toBe(404);
  await context.clearCookies();
  await signInAs(context, curator);
  const r2 = await page.goto('/admin');
  expect(r2?.status()).toBe(404);
});

test('admin sees every dashboard section with data', async ({ context, page }) => {
  await signInAs(context, admin);
  await page.goto('/admin');
  await expect(page.getByRole('heading', { level: 1, name: 'Admin' })).toBeVisible();
  for (const name of [
    'Metrics',
    'Queue',
    'Coverage',
    'Tagging accuracy',
    'Cost and AI spend',
    'Takedowns',
    'Users and roles',
    'Redesign watch drafts',
  ]) {
    await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
  }
  await expect(page.getByRole('table', { name: /Apps by category/ })).toBeVisible();
  await expectNoSeriousA11y(page);
});

test('admin changes a role and RLS blocks members from doing it directly', async ({
  context,
  page,
}) => {
  await signInAs(context, admin);
  await page.goto('/admin#users');
  await page.getByLabel('Handle').fill(member.handle);
  await page.getByLabel('New role').selectOption('creator');
  await page.getByRole('button', { name: 'Change role' }).click();
  await expect(page.getByText(`@${member.handle} is now a creator.`)).toBeVisible();
  const [row] = await sql<{ role: string }[]>`select role from profiles where id = ${member.id}`;
  expect(row?.role).toBe('creator');

  // A member cannot change roles even with direct SQL under RLS.
  const rows = await as(
    userClaims(member.id),
    (tx) => tx`update profiles set role = 'admin' where id = ${curator.id} returning id`,
    sql,
  );
  expect(rows.length).toBe(0);
});

test('curator labels a gold screen and the label is stored', async ({ context, page }) => {
  await signInAs(context, curator);
  await page.goto('/admin/gold');
  await expect(page.getByRole('heading', { level: 1, name: 'Gold labels' })).toBeVisible();
  const screenId = await page.locator('input[name="screen_id"]').inputValue();
  await page.getByLabel('Screen type').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Save and next' }).click();
  await expect(page.locator('input[name="screen_id"]')).not.toHaveValue(screenId);
  const [row] = await sql<{ n: number }[]>`
    select count(*)::int as n from gold_labels where screen_id = ${screenId} and labeled_by = ${curator.id}`;
  expect(row?.n).toBe(1);
  await expectNoSeriousA11y(page);
});
