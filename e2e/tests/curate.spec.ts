import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';

/** P1-31: a member submits, a curator approves, the screenshot is in the library. */
const DB = process.env.E2E_DATABASE_URL ?? 'postgres://postgres@127.0.0.1:54322/onepress';
const psql = (sql: string) => execFileSync('psql', [DB, '-Atc', sql]).toString().trim();

// Approvals create real apps and screens; remove them so test data never reaches public lists.
test.afterAll(() => {
  psql(`delete from apps where slug ~ '^e2e-[a-z0-9]+-example$'`);
  psql(
    `delete from explorer_candidates where url ~ '^https://(e2e|reject)-[a-z0-9]+\\.example\\.com'`,
  );
  psql(`delete from submissions where url ~ '^https://(e2e|reject)-[a-z0-9]+\\.example\\.com'`);
});

async function signIn(page: Page, email: string, next: string) {
  await page.goto(`/signin?next=${encodeURIComponent(next)}`);
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await page.getByTestId('dev-magic-link').click();
}

test('submit, approve, visible in the library; members cannot open the queue', async ({
  browser,
}) => {
  const stamp = Date.now().toString(36);
  const host = `e2e-${stamp}.example.com`;
  const slug = `e2e-${stamp}-example`;

  // Member submits with one screenshot.
  const member = await (await browser.newContext()).newPage();
  const shot = await member.screenshot({ type: 'png' }).catch(() => null);
  await signIn(member, `member-${stamp}@example.com`, '/submit');
  await expect(member.getByRole('heading', { level: 1, name: 'Submit an app' })).toBeVisible();
  await member.getByLabel('App link').fill(`https://${host}/pricing`);
  await member.getByLabel(/Why it is good/).fill('Calm pricing page');
  const png =
    shot && shot.length > 100 ? shot : await member.screenshot({ type: 'png', fullPage: false });
  await member
    .getByLabel(/Screenshots/)
    .setInputFiles({ name: 'pricing.png', mimeType: 'image/png', buffer: png });
  await member.getByRole('button', { name: 'Submit for review' }).click();
  await expect(member.getByRole('status')).toContainText('in the curator queue', {
    timeout: 15_000,
  });
  await expect(member.getByText(`https://${host}/pricing`)).toBeVisible();
  await expect(member.getByText('Waiting for a curator').first()).toBeVisible();

  // The member cannot open the queue.
  const denied = await member.goto('/curate');
  expect(denied?.status()).toBe(404);

  // A curator approves it as a pricing page.
  const curatorEmail = `curator-${stamp}@example.com`;
  const curator = await (await browser.newContext()).newPage();
  await signIn(curator, curatorEmail, '/me');
  psql(
    `update profiles set role = 'curator' where id = (select id from auth.users where email = '${curatorEmail}')`,
  );
  await curator.goto('/curate');
  await expect(curator.getByRole('heading', { level: 1, name: 'Curator queue' })).toBeVisible();
  const card = curator.getByTestId('submission').filter({ hasText: host });
  await expect(card.getByRole('img', { name: 'Submitted screenshot' })).toBeVisible();
  await card.getByLabel('Screen type').selectOption('pricing');
  await card.getByRole('button', { name: 'Approve' }).click();
  // Reviewed submissions leave the queue.
  await expect(card).toHaveCount(0);

  // Visible to anyone in the library, under its new app.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/library?app=${slug}`);
  await expect(visitor.locator('main article').first()).toBeVisible();
  await visitor.goto(`/a/${slug}`);
  await expect(visitor.getByRole('heading', { level: 1 })).toBeVisible();

  // The member sees the outcome.
  await member.goto('/submit');
  await expect(member.getByText('In the library').first()).toBeVisible();
});

test('rejecting needs a reason', async ({ page }) => {
  const stamp = Date.now().toString(36);
  const email = `curator2-${stamp}@example.com`;
  await signIn(page, email, '/me');
  psql(
    `update profiles set role = 'curator' where id = (select id from auth.users where email = '${email}')`,
  );
  const uid = psql(`select id from auth.users where email = '${email}'`);
  psql(
    `insert into submissions (user_id, url) values ('${uid}', 'https://reject-${stamp}.example.com/')`,
  );
  await page.goto('/curate');
  const card = page.getByTestId('submission').filter({ hasText: `reject-${stamp}` });
  await card.getByRole('button', { name: 'Reject' }).click();
  await expect(card.getByRole('alert')).toContainText('reason');
  await card.getByLabel(/Reason for the submitter/).fill('Not a product screen');
  await card.getByRole('button', { name: 'Reject' }).click();
  await expect(card).toHaveCount(0);
  expect(
    psql(`select status from submissions where url = 'https://reject-${stamp}.example.com/'`),
  ).toBe('rejected');
});
