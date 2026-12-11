import { expect, test } from '@playwright/test';
import { expectNoSeriousA11y, signInAs, sql } from './helpers';

const TITLE = 'E2E breakdown of a settings page';

test.afterAll(async () => {
  const rows = await sql<{ id: string }[]>`select id from weekly_issues where title = ${TITLE}`;
  for (const r of rows) {
    await sql`delete from email_outbox where kind = 'weekly' and subject like ${'%' + TITLE}`;
    await sql`delete from weekly_issues where id = ${r.id}`;
  }
});

test('the archive and issue #1 render with embedded screens', async ({ page }) => {
  await page.goto('/weekly');
  await expect(
    page.locator('#main').getByRole('heading', { level: 1, name: 'Weekly breakdown' }),
  ).toBeVisible();
  await expectNoSeriousA11y(page);
  await page
    .locator('#main')
    .getByRole('link', { name: /The quiet pricing page/ })
    .click();
  await expect(page).toHaveURL(/\/weekly\/1-the-quiet-pricing-page$/);
  const main = page.locator('#main');
  await expect(
    main.getByRole('heading', { level: 1, name: 'The quiet pricing page' }),
  ).toBeVisible();
  await expect(main.getByRole('heading', { level: 2, name: 'One primary action' })).toBeVisible();
  await expect(main.locator('figure img')).toHaveCount(2);
  await expect(main.locator('figure').first()).toContainText('Screen from');
  const ld = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').first().textContent()) ?? '[]',
  );
  expect(ld[0]['@type']).toBe('Article');
  expect(ld[1]['@type']).toBe('BreadcrumbList');
  await expectNoSeriousA11y(page);
  await page.goto('/weekly/1');
  await expect(
    main.getByRole('heading', { level: 1, name: 'The quiet pricing page' }),
  ).toBeVisible();
});

test('a curator writes, publishes and sends an issue once', async ({ page, context }) => {
  await signInAs(context, 'dennis');
  await page.goto('/community/weekly');
  const main = page.locator('#main');
  await expectNoSeriousA11y(page);
  await main.getByLabel('Title').fill(TITLE);
  await main.getByLabel('Summary').fill('Labels on the left, toggles on one edge.');
  await main
    .getByLabel('Breakdown')
    .fill(
      'Settings pages work when they read like a list.\n\n## One edge\n\n- Toggles align on the right.',
    );
  await main.getByRole('button', { name: 'Save draft' }).click();
  await expect(page).toHaveURL(/\/community\/weekly\/[0-9a-f-]{36}$/);
  const [issue] = await sql<{ id: string; slug: string; number: number }[]>`
    select id, slug, number from weekly_issues where title = ${TITLE}`;

  // Drafts are hidden from the public archive.
  const anon = await page.context().browser()!.newContext();
  const pa = await anon.newPage();
  await pa.goto(`/weekly/${issue!.slug}`);
  await expect(pa.locator('#main').getByRole('heading', { level: 1, name: TITLE })).toHaveCount(0);

  await main.getByRole('button', { name: 'Publish' }).click();
  await expect(main.getByRole('button', { name: 'Send to members' })).toBeVisible();
  await pa.goto(`/weekly/${issue!.slug}`);
  await expect(pa.locator('#main').getByRole('heading', { level: 1, name: TITLE })).toBeVisible();

  const [{ subs }] = (await sql<{ subs: number }[]>`
    select count(*)::int as subs from profiles p join auth.users u on u.id = p.id
    where p.email_opt_in and not (p.email_unsubscribed && array['all', 'weekly'])`) as [
    { subs: number },
  ];
  await main.getByRole('button', { name: 'Send to members' }).click();
  await main.getByRole('button', { name: 'Yes, send' }).click();
  await expect(
    main.getByText(`Sent to ${subs.toLocaleString('en-US')} members`).first(),
  ).toBeVisible();
  const mails = await sql<{ html: string; text: string; unsubscribe_token: string }[]>`
    select html, text, unsubscribe_token from email_outbox where kind = 'weekly' and subject = ${`1press weekly #${issue!.number}: ${TITLE}`}`;
  expect(mails.length).toBe(subs);
  const links = new Set(
    [...mails[0]!.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!.replace(/\?.*$/, '')),
  );
  expect([...links].sort()).toEqual(
    [
      expect.stringMatching(/\/unsubscribe$/),
      expect.stringMatching(new RegExp(`/weekly/${issue!.slug}$`)),
    ].sort(),
  );
  await expect(main.getByRole('button', { name: 'Send to members' })).toHaveCount(0);
  await anon.close();
});
