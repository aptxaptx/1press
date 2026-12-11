import { expect, test } from '@playwright/test';
import {
  cleanupMembers,
  expectNoSeriousA11y,
  freshMember,
  profileId,
  seedCollectionId,
  signInAs,
  sql,
} from './helpers';

test.afterAll(cleanupMembers);

test('comment, reply, edit, delete, report and moderate', async ({ browser }) => {
  const id = await seedCollectionId();
  const path = `/collections/${id}`;
  const author = await freshMember('e2e_a');
  const replier = await freshMember('e2e_r');
  const body = `A calm grid ${Date.now()}`;

  // Author comments, edits, then deletes a second comment.
  const a = await browser.newContext();
  await signInAs(a, author);
  const pa = await a.newPage();
  await pa.goto(path);
  const main = pa.locator('#main');
  await main.getByLabel('Add a comment').fill(body);
  await main.getByRole('button', { name: 'Post comment' }).click();
  const mine = main.getByRole('article', { name: /Comment by e2e_a/ }).filter({ hasText: body });
  await expect(mine).toBeVisible();
  await mine.getByRole('button', { name: 'Edit' }).click();
  await mine.getByLabel('Edit your comment').fill(`${body} (edited)`);
  await mine.getByRole('button', { name: 'Save' }).click();
  await expect(main.getByText(`${body} (edited)`)).toBeVisible();
  await expectNoSeriousA11y(pa);

  await main.getByLabel('Add a comment').fill('Second thought');
  await main.getByRole('button', { name: 'Post comment' }).click();
  const second = main.getByRole('article').filter({ hasText: 'Second thought' });
  await second.getByRole('button', { name: 'Delete' }).click();
  await second.getByRole('button', { name: 'Delete' }).click();
  await expect(main.getByText('Second thought')).toHaveCount(0);

  // Another member replies and reports the first comment.
  const r = await browser.newContext();
  await signInAs(r, replier);
  const pr = await r.newPage();
  await pr.goto(path);
  const first = pr
    .locator('#main')
    .getByRole('article')
    .filter({ hasText: `${body} (edited)` });
  await first.getByRole('button', { name: /^Reply/ }).click();
  await pr
    .locator('#main')
    .getByLabel(/^Reply to/)
    .fill('Agreed, the spacing is right.');
  await pr.locator('#main').getByRole('button', { name: 'Post reply' }).click();
  await expect(pr.locator('#main').getByRole('list', { name: /Replies to/ })).toContainText(
    'Agreed, the spacing is right.',
  );
  await first.getByRole('button', { name: 'Report' }).click();
  await first.getByLabel('Harassment or a personal attack').check();
  await first.getByLabel('Details (optional)').fill('e2e report');
  await first.getByRole('button', { name: 'Send report' }).click();
  await expect(first.getByText('Reported. A curator will look at it.')).toBeVisible();

  const [c] = await sql<{ id: string }[]>`
    select id from comments where user_id = ${await profileId(author)} and status = 'visible'`;
  expect(c).toBeTruthy();

  // Curator hides it from the queue and resolves the report.
  const cur = await browser.newContext();
  await signInAs(cur, 'dennis');
  const pc = await cur.newPage();
  await pc.goto('/community/moderation');
  const report = pc.locator('#main [data-testid="report"]').filter({ hasText: 'e2e report' });
  await expect(report).toContainText('Harassment or a personal attack');
  await expectNoSeriousA11y(pc);
  await report.getByRole('button', { name: 'Hide comment and resolve' }).click();
  await expect(
    pc.locator('#main [data-testid="report"]').filter({ hasText: 'e2e report' }),
  ).toHaveCount(0);
  await expect
    .poll(
      async () =>
        (await sql<{ status: string }[]>`select status from comments where id = ${c!.id}`)[0]
          ?.status,
    )
    .toBe('hidden');
  const [rep] = await sql<{ status: string; reviewer_id: string }[]>`
    select status, reviewer_id from reports where item_type = 'comment' and item_id = ${c!.id}`;
  expect(rep!.status).toBe('resolved');

  // Visitors no longer see it; the reply stays.
  const v = await browser.newContext();
  const pv = await v.newPage();
  await pv.goto(path);
  await expect(pv.locator('#main').getByText(`${body} (edited)`)).toHaveCount(0);
  await expect(pv.locator('#main').getByText('Agreed, the spacing is right.')).toBeVisible();

  // Restore from the comments list.
  await pc.reload();
  const row = pc
    .locator('#main [data-testid="moderation-comment"]')
    .filter({ hasText: `${body} (edited)` });
  await row.getByRole('button', { name: 'Restore' }).click();
  await expect
    .poll(
      async () =>
        (await sql<{ status: string }[]>`select status from comments where id = ${c!.id}`)[0]
          ?.status,
    )
    .toBe('visible');
  for (const ctx of [a, r, cur, v]) await ctx.close();
});

test('comments are rate limited to 10 an hour', async ({ page, context }) => {
  const handle = await freshMember();
  const me = await profileId(handle);
  const id = await seedCollectionId();
  await sql`insert into comments (user_id, item_type, item_id, body)
    select ${me}, 'collection', ${id}, 'filler ' || g from generate_series(1, 10) g`;
  await signInAs(context, handle);
  await page.goto(`/collections/${id}`);
  await page.locator('#main').getByLabel('Add a comment').fill('one more');
  await page.locator('#main').getByRole('button', { name: 'Post comment' }).click();
  await expect(page.locator('#main').getByRole('alert')).toContainText('commenting a lot');
});

test('moderation is curator only', async ({ page, context }) => {
  await signInAs(context, 'sam');
  const res = await page.goto('/community/moderation');
  if (res?.status() !== 404) await expect(page.locator('#main h1')).not.toHaveText('Moderation');
});
