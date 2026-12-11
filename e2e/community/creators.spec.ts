import { expect, test } from '@playwright/test';
import { hashInviteCode } from '../../packages/community/src/invites';
import { cleanupMembers, expectNoSeriousA11y, freshMember, signInAs, sql } from './helpers';

test.afterAll(cleanupMembers);

test('directory lists seed creators', async ({ page }) => {
  await page.goto('/creators');
  await expect(
    page.locator('#main').getByRole('heading', { level: 1, name: 'Creators' }),
  ).toBeVisible();
  await expect(page.locator('#main').getByRole('link', { name: /Mira Okafor/ })).toBeVisible();
  await expectNoSeriousA11y(page);
});

test('a member applies, a curator approves, the member becomes a creator', async ({ browser }) => {
  const handle = await freshMember('apply');
  const member = await browser.newContext();
  await signInAs(member, handle);
  const page = await member.newPage();
  await page.goto('/creators/apply');
  await page.getByLabel('Portfolio link').fill('https://example.com/portfolio');
  await page.getByLabel('Note for the curators').fill('Dashboards and settings screens.');
  await page.locator('#main').getByRole('button', { name: 'Send application' }).click();
  await expect(page.locator('#main').getByRole('status')).toContainText('Application sent');
  await page.reload();
  await expect(page.locator('#main').getByText('Your application is in review')).toBeVisible();

  const curator = await browser.newContext();
  await signInAs(curator, 'dennis');
  const cpage = await curator.newPage();
  await cpage.goto('/creators/review');
  const card = cpage.locator('#main li', { hasText: `@${handle}` });
  await card.getByRole('button', { name: 'Approve' }).click();
  await expect(cpage.locator('#main li', { hasText: `@${handle}` })).toHaveCount(0);

  const [p] = await sql<{ role: string }[]>`select role from profiles where handle = ${handle}`;
  expect(p?.role).toBe('creator');
  await page.goto('/creators/apply');
  await expect(page.locator('#main').getByText('You are already a creator')).toBeVisible();
  await member.close();
  await curator.close();
});

test('an invited creator skips review and lands in the studio', async ({ page, context }) => {
  const handle = await freshMember('invite');
  const code = `e2e-${Date.now()}`;
  await sql`insert into creator_invites (code_hash, note) values (${hashInviteCode(code)}, 'e2e')`;
  await signInAs(context, handle);
  await page.goto(`/creators/invite/${code}`);
  await page.locator('#main').getByRole('button', { name: 'Accept invite' }).click();
  await page.waitForURL(/\/studio/);
  const [p] = await sql<{ role: string }[]>`select role from profiles where handle = ${handle}`;
  expect(p?.role).toBe('creator');
});

test('a used invite shows an error to someone else', async ({ page, context }) => {
  const handle = await freshMember('late');
  await signInAs(context, handle);
  const code = `used-${Date.now()}`;
  const first = await freshMember('first');
  await sql`insert into creator_invites (code_hash, used_by, used_at) values (${hashInviteCode(code)}, (select id from profiles where handle = ${first}), now())`;
  await page.goto(`/creators/invite/${code}`);
  await page.locator('#main').getByRole('button', { name: 'Accept invite' }).click();
  await expect(
    page.locator('#main').getByText('This invite was already used by someone else.'),
  ).toBeVisible();
});
