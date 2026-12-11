import { expect, test } from '@playwright/test';
import { anonClaims, as } from '@1press/db';
import { expectNoSeriousA11y, settingsPng, signInAs, sql } from './helpers';

const TITLE = `E2E calm settings ${Date.now().toString(36)}`;

test.afterAll(async () => {
  await sql`delete from screens where id in (select screen_id from patterns where title = ${TITLE})`;
  await sql`delete from notifications where payload ->> 'title' = ${TITLE}`;
});

test('draft, submit, curator approves, pattern publishes; drafts stay private', async ({
  browser,
}) => {
  const creator = await browser.newContext();
  await signInAs(creator, 'mira');
  const page = await creator.newPage();
  const main = page.locator('#main');

  await page.goto('/studio');
  await main.getByRole('link', { name: 'New pattern' }).first().click();
  await page.getByLabel('Title').fill(TITLE);
  await page.getByLabel('Screenshot').setInputFiles({
    name: 'settings-toggles.png',
    mimeType: 'image/png',
    buffer: settingsPng(),
  });
  await main.getByRole('button', { name: 'Create draft' }).click();
  await expect(page).toHaveURL(/\/studio\/[0-9a-f-]{36}\?created=1/);
  const id = page.url().match(/studio\/([0-9a-f-]{36})/)![1]!;

  // Tokens measured from the PNG, tags guessed from the file name; all editable.
  await expect(main.getByText('Palette measured from the screenshot')).toBeVisible();
  await expect(page.getByLabel('Accent', { exact: true })).toHaveValue('#5b45e0');
  await expect(page.getByLabel('Ink', { exact: true })).toHaveValue('#1c1b3a');
  await expect(page.getByLabel('Screen type')).toHaveValue('settings');
  await expect(page.getByLabel('UI elements')).toHaveValue('toggle');
  await expectNoSeriousA11y(page);

  // Submitting early lists what is missing and keeps what was typed.
  await page.getByLabel('Point 1', { exact: true }).fill('One primary action');
  await main.getByRole('button', { name: 'Submit for review' }).click();
  await expect(main.getByRole('alert')).toContainText('Write 3 to 5 why points.');
  await expect(page.getByLabel('Point 1', { exact: true })).toHaveValue('One primary action');

  await page.getByLabel('Point 1 explanation').fill('Only the save button uses the accent.');
  await page.getByLabel('Point 2', { exact: true }).fill('Grouped toggles');
  await page
    .getByLabel('Point 2 explanation')
    .fill('Related switches sit together under one label.');
  await page.getByLabel('Point 3', { exact: true }).fill('Quiet canvas');
  await page
    .getByLabel('Point 3 explanation')
    .fill('A soft canvas lets the white panel carry the content.');
  await page
    .getByLabel('The prompt builders copy')
    .fill(
      'Build a settings page: a white panel on a lavender canvas, grouped toggle rows and one violet save button.',
    );
  await main.getByRole('button', { name: 'Save draft' }).click();
  await expect(main.getByRole('status').filter({ hasText: 'Draft saved.' })).toBeVisible();

  // Private: anonymous visitors and other creators cannot read the draft.
  const anonRows = await as(anonClaims, (tx) => tx`select 1 from patterns where id = ${id}`, sql);
  expect(anonRows).toHaveLength(0);
  const other = await browser.newContext();
  await signInAs(other, 'tomas');
  const otherPage = await other.newPage();
  await otherPage.goto(`/studio/${id}`);
  await expect(otherPage.getByText(TITLE)).toHaveCount(0);
  await expect(otherPage.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
  await other.close();

  await main.getByRole('button', { name: 'Submit for review' }).click();
  await expect(page).toHaveURL(/\/studio\?submitted=1/);
  const row = main.locator('li', { hasText: TITLE });
  await expect(row.getByText('In review')).toBeVisible();

  const curator = await browser.newContext();
  await signInAs(curator, 'dennis');
  const cpage = await curator.newPage();
  await cpage.goto('/studio/review');
  const card = cpage.locator('#main li', { has: cpage.getByRole('heading', { name: TITLE }) });
  await expect(card.getByText('Grouped toggles')).toBeVisible();
  await expectNoSeriousA11y(cpage);
  await card.getByRole('button', { name: `Approve ${TITLE}` }).click();
  await expect(card).toHaveCount(0);

  const [p] = await sql<{ status: string; screen_status: string }[]>`
    select p.status, s.status as screen_status from patterns p join screens s on s.id = p.screen_id where p.id = ${id}`;
  expect(p).toEqual({ status: 'published', screen_status: 'published' });
  const anonAfter = await as(anonClaims, (tx) => tx`select 1 from patterns where id = ${id}`, sql);
  expect(anonAfter).toHaveLength(1);
  const [note] = await sql<
    { kind: string }[]
  >`select kind from notifications where payload ->> 'itemId' = ${id}`;
  expect(note?.kind).toBe('pattern_approved');

  await page.goto('/studio');
  await expect(main.locator('li', { hasText: TITLE }).getByText('Published')).toBeVisible();
  await creator.close();
  await curator.close();
});

test('members without creator access are sent to apply', async ({ page, context }) => {
  await signInAs(context, 'sam');
  await page.goto('/studio');
  await expect(
    page.locator('#main').getByRole('link', { name: 'Apply to be a creator' }),
  ).toBeVisible();
  await page.goto('/studio/new');
  await expect(page).toHaveURL(/\/studio$/);
});

test('analytics shows pulls by source from the pulls table', async ({ page, context }) => {
  await signInAs(context, 'mira');
  const [{ id }] = (await sql`select id from profiles where handle = 'mira'`) as unknown as [
    { id: string },
  ];
  const [counts] = await sql<{ n: number }[]>`
    select count(*)::int as n from pulls where creator_id = ${id} and created_at >= (((now() at time zone 'utc')::date - 29)::timestamp at time zone 'utc')`;
  await page.goto('/studio/analytics');
  const main = page.locator('#main');
  await expect(main.getByRole('heading', { name: 'Pulls over time' })).toBeVisible();
  await expect(main.getByText('Pulls, last 30 days').locator('..')).toContainText(
    counts!.n.toLocaleString('en-US'),
  );
  await main.getByText('Show as a table').click();
  await expect(main.getByRole('table', { name: 'Pulls per day by source' })).toBeVisible();
  await expectNoSeriousA11y(page);
});
