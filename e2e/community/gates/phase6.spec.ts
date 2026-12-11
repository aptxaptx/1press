import { expect, test } from '@playwright/test';
import { cleanupMembers, expectNoSeriousA11y, freshMember, signInAs, sql } from '../helpers';

/**
 * Phase 6 gate (P6-11): an invited designer publishes a system and sees pulls.
 * Curator creates an invite, the designer accepts it and becomes a creator, builds and publishes
 * a design system, a curator approves it, a visitor pulls it by copy, an AI tool pulls it through
 * the MCP (log_system_pull with source 'mcp', as services/mcp logs it), and the creator sees both
 * pulls, by source and client, in /studio/analytics.
 */
test.describe.configure({ mode: 'serial' });

let slug = '';
test.afterAll(async () => {
  if (slug) await sql`delete from systems where slug = ${slug}`;
  await cleanupMembers();
});

test('invite, publish a system, pull by copy and MCP, see pulls in analytics', async ({
  browser,
}) => {
  test.setTimeout(120_000);

  // 1. A curator creates an invite link.
  const curator = await browser.newContext();
  await signInAs(curator, 'dennis');
  const cpage = await curator.newPage();
  await cpage.goto('/creators/review');
  await cpage.locator('#main').getByLabel('Who is this invite for').fill('Phase 6 gate designer');
  await cpage.locator('#main').getByRole('button', { name: 'Create invite link' }).click();
  const link = (await cpage.locator('#main code').first().textContent())!.trim();
  expect(link).toMatch(/\/creators\/invite\/.+/);

  // 2. The designer accepts it and lands in the studio as a creator.
  const handle = await freshMember('gate6');
  const designer = await browser.newContext();
  const userId = await signInAs(designer, handle);
  const page = await designer.newPage();
  await page.goto(new URL(link).pathname);
  await page.locator('#main').getByRole('button', { name: 'Accept invite' }).click();
  await page.waitForURL(/\/studio/);
  const [p] = await sql<{ role: string }[]>`select role from profiles where id = ${userId}`;
  expect(p?.role).toBe('creator');

  // 3. They build a system and publish version 1, which goes to curator review.
  const name = `Gate six ${Date.now().toString(36)}`;
  await page.goto('/studio/systems/new', { waitUntil: 'networkidle' });
  const main = page.locator('#main');
  await main.getByLabel('Name', { exact: true }).fill(name);
  await expect(main.getByTestId('validation')).toContainText('Valid');
  await main.getByRole('button', { name: 'Publish version 1' }).click();
  await page.waitForURL(/\/studio\/systems\/edit\/.+\?published=1/);
  const id = new URL(page.url()).pathname.split('/').pop()!;
  const [sys] = await sql<{ slug: string; status: string; current_version_id: string }[]>`
    select slug, status, current_version_id from systems where id = ${id}`;
  slug = sys!.slug;
  expect(sys!.status).toBe('review');

  // 4. A curator approves it from the review queue.
  await cpage.goto('/studio/review');
  const card = cpage.locator('#main li', { has: cpage.getByRole('heading', { name }) });
  await card.getByRole('button', { name: `Approve ${name}` }).click();
  await expect(card).toHaveCount(0);
  const [approved] = await sql<{ status: string }[]>`select status from systems where id = ${id}`;
  expect(approved?.status).toBe('published');

  // 5. A visitor pulls it by copy.
  const visitor = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
  const vpage = await visitor.newPage();
  await vpage.goto(`/s/${slug}`, { waitUntil: 'networkidle' });
  await expect(vpage.locator('#main').getByText(`get_system("${slug}")`)).toBeVisible();
  await vpage.getByTestId('pull').click();
  await expect(vpage.getByTestId('pull-count')).toHaveText('1');
  await expect
    .poll(
      async () =>
        (await sql`select 1 from pulls where item_type = 'system' and item_id = ${id}`).length,
    )
    .toBe(1);

  // 6. An AI tool pulls it through the MCP.
  await sql`select log_system_pull(${id}, 'mcp', 'claude')`;

  const pulls = await sql<
    { source: string; client: string | null; creator_id: string; version_id: string }[]
  >`
    select source, client, creator_id, version_id from pulls
    where item_type = 'system' and item_id = ${id} order by id`;
  expect(pulls.map((r) => r.source).sort()).toEqual(['copy', 'mcp']);
  for (const r of pulls) {
    expect(r.creator_id).toBe(userId);
    expect(r.version_id).toBe(sys!.current_version_id);
  }

  // 7. The creator sees both pulls in analytics.
  await page.goto('/studio/analytics');
  await expect(main.getByText('Pulls, all time').locator('..')).toContainText('2');
  const top = main.locator('section[aria-labelledby="top"]');
  await expect(top.getByRole('row', { name: new RegExp(name) })).toContainText('2');
  const where = main.locator('section[aria-labelledby="where"]');
  await expect(where.getByRole('row', { name: /claude/ })).toContainText('1');
  await main.getByText('Show as a table').click();
  const table = main.getByRole('table', { name: 'Pulls per day by source' });
  const today = new Date().toISOString().slice(0, 10);
  await expect(table.getByRole('row', { name: new RegExp(today) })).toBeVisible();
  await expectNoSeriousA11y(page);

  await curator.close();
  await designer.close();
  await visitor.close();
});
