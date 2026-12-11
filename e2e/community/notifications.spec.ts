import { expect, test } from '@playwright/test';
import { queueEmails } from '../../packages/community/src/outbox';
import { signUnsubscribe } from '../../packages/community/src/notifications';
import { cleanupOwnMembers, expectNoSeriousA11y, ownMember, signInAs, sql } from './helpers';

const SECRET = process.env.ONEPRESS_UNSUBSCRIBE_SECRET || 'dev-only-community-unsubscribe-secret';

test.afterAll(cleanupOwnMembers);

async function idOf(handle: string) {
  const [p] = await sql<{ id: string }[]>`select id from profiles where handle = ${handle}`;
  return p!.id;
}

test('in-app notifications: list, mark read, mark all read, email settings', async ({
  page,
  context,
}) => {
  const handle = await ownMember('notes');
  const id = await idOf(handle);
  await sql`insert into notifications (user_id, kind, payload) values
    (${id}, 'new_follower', ${sql.json({ handle: 'mira' })}),
    (${id}, 'pattern_changes', ${sql.json({ itemId: '7d0c2a5e-6f1b-4c2e-9a77-0c1f6d1b2a3c', title: 'Quiet table', reason: 'Crop the sidebar.' })}),
    (${id}, 'pull_milestone', ${sql.json({ milestone: 100, total: 101 })})`;
  await signInAs(context, handle);
  await page.goto('/me/notifications');
  const main = page.locator('#main');
  await expect(main.getByText('3 unread')).toBeVisible();
  await expect(main.getByRole('link', { name: /@mira started following you\./ })).toHaveAttribute(
    'href',
    '/@mira',
  );
  await expect(main.getByText('Crop the sidebar.')).toBeVisible();
  await expectNoSeriousA11y(page);

  await main.getByRole('button', { name: 'Mark read: @mira started following you.' }).click();
  await expect(main.getByText('2 unread')).toBeVisible();
  await main.getByRole('button', { name: 'Mark all read' }).click();
  await expect(main.getByText('All caught up')).toBeVisible();

  await main.getByRole('checkbox', { name: /Comments on your work/ }).uncheck();
  await main.getByRole('checkbox', { name: /Monthly benchmark/ }).uncheck();
  await main.getByRole('button', { name: 'Save email settings' }).click();
  await expect(main.getByRole('status').filter({ hasText: 'Email settings saved.' })).toBeVisible();
  const [p] = await sql<
    { email_unsubscribed: string[] }[]
  >`select email_unsubscribed from profiles where id = ${id}`;
  expect(p!.email_unsubscribed.sort()).toEqual(['benchmark', 'comment']);
});

test('emails: one link and one unsubscribe; unsubscribe page and one-click POST', async ({
  page,
  request,
}) => {
  const handle = await ownMember('mail');
  const id = await idOf(handle);
  await sql`insert into notifications (user_id, kind, payload)
    values (${id}, 'featured', ${sql.json({ itemType: 'pattern', title: 'Calm settings', slug: 'calm-settings' })})`;
  await queueEmails(sql, {
    origin: process.env.BASE_URL || 'http://localhost:3005',
    secret: SECRET,
    lifecycle: ['welcome'],
  });
  const mails = await sql<
    { kind: string; html: string; headers: Record<string, string>; unsubscribe_token: string }[]
  >`
    select kind, html, headers, unsubscribe_token from email_outbox where user_id = ${id} order by kind`;
  expect(mails.map((m) => m.kind)).toEqual(['featured', 'welcome']);
  for (const m of mails) {
    const hrefs = [...m.html.matchAll(/href="([^"]+)"/g)].map((x) => x[1]!);
    expect(hrefs).toHaveLength(2);
    expect(hrefs.filter((h) => h.includes('/unsubscribe?token='))).toHaveLength(1);
    expect(m.headers['List-Unsubscribe']).toContain('/unsubscribe/one-click?token=');
  }

  // The body link opens a confirmation page; nothing changes until the button is pressed.
  const featured = mails.find((m) => m.kind === 'featured')!;
  await page.goto(`/unsubscribe?token=${encodeURIComponent(featured.unsubscribe_token)}`);
  const main = page.locator('#main');
  await expect(main.getByText('Stop featured work emails?')).toBeVisible();
  await expectNoSeriousA11y(page);
  let [p] = await sql<
    { email_unsubscribed: string[] }[]
  >`select email_unsubscribed from profiles where id = ${id}`;
  expect(p!.email_unsubscribed).toEqual([]);
  await main.getByRole('button', { name: 'Unsubscribe' }).click();
  await expect(main.getByRole('status')).toContainText(
    'You will not get featured work emails anymore.',
  );
  [p] = await sql<
    { email_unsubscribed: string[] }[]
  >`select email_unsubscribed from profiles where id = ${id}`;
  expect(p!.email_unsubscribed).toEqual(['featured']);

  // Mail clients POST to the List-Unsubscribe URL.
  const token = signUnsubscribe(id, 'all', SECRET);
  const res = await request.post(`/unsubscribe/one-click?token=${encodeURIComponent(token)}`, {
    form: { 'List-Unsubscribe': 'One-Click' },
  });
  expect(res.status()).toBe(200);
  [p] = await sql<
    { email_unsubscribed: string[] }[]
  >`select email_unsubscribed from profiles where id = ${id}`;
  expect(p!.email_unsubscribed).toEqual(['all']);
  const bad = await request.post('/unsubscribe/one-click?token=forged.token');
  expect(bad.status()).toBe(400);
  await page.goto('/unsubscribe?token=forged.token');
  await expect(main.getByText('This link is not valid.')).toBeVisible();
});
