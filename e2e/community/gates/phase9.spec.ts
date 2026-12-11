import { expect, test } from '@playwright/test';
import { cleanupMembers, expectNoSeriousA11y, freshMember, signInAs, sql } from '../helpers';

/**
 * Phase 9 gate (P9-10): the first weekly breakdown goes out.
 * A member saves and collects the issue's featured pattern, follows its creator and collects it;
 * a curator sends weekly #1 to every subscribed member through the outbox; the member's email has
 * exactly one link (the issue) and one unsubscribe, and the unsubscribe link works.
 * Re-runnable: issue #1's sent state is reset first (local database only).
 */
test.describe.configure({ mode: 'serial' });

const ISSUE_SLUG = '1-the-quiet-pricing-page';

test.beforeAll(async () => {
  await sql`delete from email_outbox where kind = 'weekly' and subject like '1press weekly #1:%'`;
  await sql`update weekly_issues set sent_at = null, recipients = null where slug = ${ISSUE_SLUG}`;
});
test.afterAll(cleanupMembers);

test('a member engages, a curator sends weekly #1, the email has one link and one unsubscribe', async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const handle = await freshMember('gate9');
  const member = await browser.newContext();
  const userId = await signInAs(member, handle);
  const page = await member.newPage();
  const main = page.locator('#main');

  // The member reads the issue (public, embedded screens) and engages with it.
  await page.goto(`/weekly/${ISSUE_SLUG}`);
  await expect(
    main.getByRole('heading', { level: 1, name: 'The quiet pricing page' }),
  ).toBeVisible();
  const save = main.getByRole('button', { name: /^Save/ }).first();
  await save.click();
  await expect(save).toHaveAttribute('aria-pressed', 'true');
  await main.getByTestId('collect-button').first().click();
  await main.getByLabel('New collection title').first().fill('Gate nine picks');
  await main.getByRole('button', { name: 'Create', exact: true }).first().click();
  await expect(main.getByText('Added to Gate nine picks.').first()).toBeVisible();
  await expect
    .poll(
      async () =>
        (
          await sql`select 1 from saves where user_id = ${userId}
            union all select 1 from collection_items i join collections c on c.id = i.collection_id
            where c.owner_id = ${userId}`
        ).length,
    )
    .toBe(2);

  // Follows a creator and sees their work in the feed.
  await page.goto('/@mira');
  await main.getByRole('button', { name: /^Follow/ }).click();
  await expect(main.getByRole('button', { name: /^Following|^Unfollow/ })).toBeVisible();
  await page.goto('/feed');
  await expect(main.getByRole('article').first()).toBeVisible();
  await expectNoSeriousA11y(page);

  // A curator sends issue #1 to every subscribed member.
  const curator = await browser.newContext();
  await signInAs(curator, 'dennis');
  const cpage = await curator.newPage();
  const [issue] = await sql<
    { id: string }[]
  >`select id from weekly_issues where slug = ${ISSUE_SLUG}`;
  await cpage.goto(`/community/weekly/${issue!.id}`);
  const cmain = cpage.locator('#main');
  await cmain.getByRole('button', { name: 'Send to members' }).click();
  await cmain.getByRole('button', { name: 'Yes, send' }).click();
  await expect(cmain.getByText(/Sent to [\d,]+ members/).first()).toBeVisible();
  const [sent] = await sql<{ sent_at: Date | null; recipients: number }[]>`
    select sent_at, recipients from weekly_issues where id = ${issue!.id}`;
  expect(sent?.sent_at).not.toBeNull();
  expect(sent!.recipients).toBeGreaterThan(0);

  // The member got exactly one weekly email: one link to the issue, one unsubscribe.
  const mails = await sql<
    { html: string; unsubscribe_token: string; status: string; headers: Record<string, string> }[]
  >`
    select html, unsubscribe_token, status, headers from email_outbox
    where kind = 'weekly' and user_id = ${userId}`;
  expect(mails).toHaveLength(1);
  const mail = mails[0]!;
  expect(mail.status).toBe('queued');
  expect(mail.headers['List-Unsubscribe']).toContain('/unsubscribe/one-click?token=');
  const hrefs = [...mail.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!);
  expect(new Set(hrefs.map((h) => h.replace(/\?.*$/, ''))).size).toBe(2);
  expect(hrefs.some((h) => h.endsWith(`/weekly/${ISSUE_SLUG}`))).toBe(true);
  expect(hrefs.filter((h) => h.includes('/unsubscribe?token='))).not.toHaveLength(0);

  // Sending twice is refused.
  await cpage.reload();
  await expect(cmain.getByRole('button', { name: 'Send to members' })).toHaveCount(0);

  // The unsubscribe link works.
  await page.goto(`/unsubscribe?token=${encodeURIComponent(mail.unsubscribe_token)}`);
  await main.getByRole('button', { name: 'Unsubscribe' }).click();
  await expect(main.getByRole('status')).toBeVisible();
  const [p] = await sql<{ email_unsubscribed: string[] }[]>`
    select email_unsubscribed from profiles where id = ${userId}`;
  expect(p!.email_unsubscribed).toContain('weekly');

  await member.close();
  await curator.close();
});
