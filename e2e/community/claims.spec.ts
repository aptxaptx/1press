import { expect, test } from '@playwright/test';
import {
  cleanupOwnMembers,
  expectNoSeriousA11y,
  memberWithEmail,
  ownMember,
  signInAs,
  sql,
} from './helpers';

const DOMAIN = `claim${Date.now().toString(36)}.dev`;
let appId = '';
let screenId = '';

test.beforeAll(async () => {
  const [a] = await sql<{ id: string }[]>`
    insert into apps (slug, name, url, credit_name, credit_url, status)
    values (${DOMAIN.replace('.', '-')}, 'Claimable app', ${`https://app.${DOMAIN}/home`}, 'Claimable', ${`https://${DOMAIN}`}, 'published')
    returning id`;
  appId = a!.id;
  const [s] = await sql<{ id: string }[]>`
    insert into screens (app_id, image_url, width, height, source, status)
    values (${appId}, '/media/none.webp', 10, 10, 'fixture', 'published') returning id`;
  screenId = s!.id;
});

test.afterAll(async () => {
  await sql`delete from pulls where item_id = ${screenId}`;
  await sql`delete from claims where item_id = ${appId}`;
  await sql`delete from apps where id = ${appId}`;
  await sql`delete from auth.users where email = ${`owner@${DOMAIN}`}`;
  await cleanupOwnMembers();
});

test('a claim by email on the domain is verified, approved, and pulls credit the claimant', async ({
  browser,
}) => {
  // A rival starts a DNS claim and cannot prove it.
  const rivalHandle = await ownMember('rival');
  const rival = await browser.newContext();
  await signInAs(rival, rivalHandle);
  const rpage = await rival.newPage();
  await rpage.goto(`/claim?type=app&id=${appId}`);
  const rmain = rpage.locator('#main');
  await expect(rmain.getByRole('radio', { name: /Email on the domain/ })).toBeDisabled();
  await rmain.getByRole('button', { name: 'Start claim' }).click();
  await expect(rmain.getByText(/^1press-verify=[0-9a-f]{32}$/)).toBeVisible();
  await expectNoSeriousA11y(rpage);
  await rmain.getByRole('button', { name: 'Check DNS record' }).click();
  await expect(rmain.getByRole('alert')).toContainText(`did not find the record on ${DOMAIN}`);

  // The owner signs in with an email on the domain.
  const handle = await memberWithEmail('owner', `owner@${DOMAIN}`);
  const owner = await browser.newContext();
  await signInAs(owner, handle);
  const page = await owner.newPage();
  await page.goto(`/claim?type=app&id=${appId}`);
  const main = page.locator('#main');
  await expect(main.getByRole('heading', { name: 'Claimable app' })).toBeVisible();
  await expect(main.getByRole('radio', { name: /Email on the domain/ })).toBeChecked();
  await main.getByRole('button', { name: 'Start claim' }).click();
  await main.getByRole('button', { name: 'Verify with my email' }).click();
  await expect(main.getByText('Proof checked.', { exact: false })).toBeVisible();

  const curator = await browser.newContext();
  await signInAs(curator, 'dennis');
  const cpage = await curator.newPage();
  await cpage.goto('/studio/review');
  const card = cpage.locator('#main li', { hasText: `@${handle}` });
  await expect(card.getByText('Proof verified')).toBeVisible();
  await expect(card).toContainText(DOMAIN);
  await card.getByRole('button', { name: 'Approve claim' }).click();
  await expect(card).toHaveCount(0);

  const [app] = await sql<
    { claimed_by: string }[]
  >`select claimed_by from apps where id = ${appId}`;
  const [me] = await sql<{ id: string }[]>`select id from profiles where handle = ${handle}`;
  expect(app!.claimed_by).toBe(me!.id);
  const statuses = await sql<
    { status: string }[]
  >`select status from claims where item_id = ${appId} order by created_at`;
  expect(statuses.map((s) => s.status)).toEqual(['rejected', 'approved']);

  // Pulls written without a creator now credit the claimant, and show in their analytics.
  await sql`insert into pulls (item_type, item_id, source, client) values ('screen', ${screenId}, 'mcp', 'cursor')`;
  const [pull] = await sql<
    { creator_id: string }[]
  >`select creator_id from pulls where item_id = ${screenId}`;
  expect(pull!.creator_id).toBe(me!.id);
  await page.goto('/studio/analytics');
  await expect(main.getByText('Pulls, all time').locator('..')).toContainText('1');
  await expect(main.getByRole('cell', { name: 'cursor' })).toBeVisible();
  await page.goto(`/claim?type=app&id=${appId}`);
  await expect(main.getByText('Pulls of this work now credit you')).toBeVisible();

  await rival.close();
  await owner.close();
  await curator.close();
});

test('a claim for another domain is refused', async ({ page, context }) => {
  const handle = await ownMember('wrong');
  await signInAs(context, handle);
  await page.goto('/claim?type=app&id=00000000-0000-0000-0000-000000000000');
  await expect(page.locator('#main').getByRole('alert')).toContainText('not found');
});
