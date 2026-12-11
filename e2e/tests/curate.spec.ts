import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';

/** P1-31: a member submits, a curator approves, the screenshot is in the library. */
const DB = process.env.E2E_DATABASE_URL ?? 'postgres://postgres@127.0.0.1:54322/onepress';
const psql = (sql: string) => execFileSync('psql', [DB, '-Atc', sql]).toString().trim();

// Approvals create real apps and screens; remove the ones this run made (parallel copies keep theirs).
const stamps: string[] = [];
const newStamp = () => {
  const s = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  stamps.push(s);
  return s;
};
test.afterAll(() => {
  for (const s of stamps) {
    psql(`delete from apps where slug = 'e2e-${s}-example'`);
    psql(`delete from explorer_candidates where url like 'https://e2e-${s}.example.com%'`);
    psql(
      `delete from submissions where url like 'https://e2e-${s}.example.com%' or url like 'https://reject-${s}.example.com%'`,
    );
  }
});

async function signIn(page: Page, email: string, next: string) {
  await page.goto(`/signin?next=${encodeURIComponent(next)}`);
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await page.getByTestId('dev-magic-link').click();
  await page.waitForURL(
    (u) => !u.pathname.startsWith('/signin') && !u.pathname.startsWith('/auth'),
  );
}

test('submit, approve, visible in the library; members cannot open the queue', async ({
  browser,
}) => {
  const stamp = newStamp();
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
  const stamp = newStamp();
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

test('a /submit?url= link survives sign-in and prefills the form', async ({ page }) => {
  const stamp = newStamp();
  const target = `https://e2e-${stamp}.example.com/pricing`;
  await page.goto(`/submit?url=${encodeURIComponent(target)}`);
  await expect(page).toHaveURL(/\/signin\?next=/);
  await page.getByLabel('Email').fill(`prefill-${stamp}@example.com`);
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await page.getByTestId('dev-magic-link').click();
  await page.waitForURL((u) => u.pathname === '/submit');
  await expect(page.getByLabel('App link')).toHaveValue(target);

  // Anything but a public http(s) link is ignored.
  await page.goto(`/submit?url=${encodeURIComponent('javascript:alert(1)')}`);
  await expect(page.getByLabel('App link')).toHaveValue('');
});

test('a curator turns a featured candidate into a pattern in review', async ({ page }) => {
  const stamp = newStamp();
  const slug = `e2e-${stamp}-example`;
  const email = `curator3-${stamp}@example.com`;
  const image = psql(`select image_url from screens where status = 'published' limit 1`);
  const appId = psql(
    `insert into apps (slug, name, url, credit_name, credit_url, status)
     values ('${slug}', 'Cand ${stamp}', 'https://e2e-${stamp}.example.com', 'Cand', 'https://e2e-${stamp}.example.com', 'published')
     returning id`,
  ).split('\n')[0];
  psql(
    `insert into screens (app_id, image_url, width, height, screen_type, score_route, rubric_avg, rubric_note, status)
     values ('${appId}', '${image}', 1440, 900, 'pricing', 'candidate', 4.9, 'Calm plan cards', 'published')`,
  );
  await signIn(page, email, '/me');
  psql(
    `update profiles set role = 'curator' where id = (select id from auth.users where email = '${email}')`,
  );
  await page.goto('/curate#candidates');
  const card = page.getByTestId('candidate').filter({ hasText: `Cand ${stamp}` });
  await expect(card).toContainText('rubric 4.9');
  await card.getByText('Make pattern').click();
  await card.getByLabel('Title', { exact: true }).fill('Calm plan cards');
  await card.getByLabel(/Why it works/).fill('Only one: not enough');
  await card.getByRole('button', { name: 'Send to review' }).click();
  await expect(card.getByRole('alert')).toContainText('3 to 5 why points');
  await expect(card.getByLabel('Title', { exact: true })).toHaveValue('Calm plan cards');
  await card
    .getByLabel(/Why it works/)
    .fill(
      'One action: The plan button is the only filled control.\nRestraint: Two weights only. #typography\nReal copy: Prices and limits, no hype.',
    );
  await card.getByRole('button', { name: 'Send to review' }).click();
  // With a pattern, the screen leaves the candidates list.
  await expect(card).toHaveCount(0);
  expect(
    psql(
      `select status || ' ' || jsonb_array_length(why) from patterns where screen_id in (select id from screens where app_id = '${appId}')`,
    ),
  ).toBe('review 3');
  await page.goto('/studio/review');
  await expect(page.getByRole('heading', { name: 'Calm plan cards' })).toBeVisible();
});
