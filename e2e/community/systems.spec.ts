import { expect, test } from '@playwright/test';
import { cleanupMembers, expectNoSeriousA11y, freshMember, signInAs, sql } from './helpers';

test.afterAll(async () => {
  await sql`delete from systems where slug like 'e2e-sys-%'`;
  await cleanupMembers();
});

async function systemId(slug: string): Promise<{ id: string; current_version_id: string }> {
  const [r] = await sql<{ id: string; current_version_id: string }[]>`
    select id, current_version_id from systems where slug = ${slug}`;
  if (!r) throw new Error(`no system ${slug}`);
  return r;
}

async function maxPullId(): Promise<number> {
  const [r] = await sql<{ m: string | null }[]>`select max(id) as m from pulls`;
  return Number(r?.m ?? 0);
}

test('browse systems, filter by source and open one', async ({ page }) => {
  await page.goto('/systems');
  const main = page.locator('#main');
  await expect(main.getByRole('heading', { level: 1, name: 'Design systems' })).toBeVisible();
  await expect(main.getByRole('link', { name: 'Ledger' })).toBeVisible();
  await expectNoSeriousA11y(page);

  await main.getByRole('link', { name: 'From real apps' }).click();
  await expect(page).toHaveURL(/source=explorer/);
  await expect(main.getByRole('link', { name: 'Lavender Press' })).toBeVisible();
  await expect(main.getByRole('link', { name: 'Ledger' })).toHaveCount(0);

  await page.goto('/systems');
  await main.getByRole('link', { name: 'Ledger' }).click();
  await expect(page).toHaveURL(/\/s\/ledger$/);
  await expect(main.getByRole('heading', { level: 1, name: 'Ledger' })).toBeVisible();
  await expect(main.getByText('By Mira Okafor')).toBeVisible();
  await expect(main.getByText('get_system("ledger")', { exact: false })).toBeVisible();
  await expect(page).toHaveTitle(/Ledger design system/);
});

test('system page previews in light and dark and passes axe', async ({ page }) => {
  await page.goto('/s/ledger');
  const preview = page.getByTestId('system-preview');
  await expect(preview).toHaveAttribute('data-mode', 'light');
  await expect(preview).toHaveCSS('background-color', 'rgb(245, 244, 239)');
  // Retry the click until the client component has hydrated.
  await expect(async () => {
    await page.getByRole('button', { name: 'Dark', exact: true }).click();
    await expect(preview).toHaveAttribute('data-mode', 'dark', { timeout: 500 });
  }).toPass();
  await expect(preview).toHaveCSS('background-color', 'rgb(17, 21, 19)');
  await expectNoSeriousA11y(page);
});

test('pull logs a pull with the current version id', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const sys = await systemId('ledger');
  const before = await maxPullId();
  await page.goto('/s/ledger', { waitUntil: 'networkidle' });
  const count = page.getByTestId('pull-count');
  const n = Number((await count.textContent())?.replace(/,/g, ''));
  await page.getByTestId('pull').click();
  await expect(count).toHaveText(String(n + 1));
  await expect(page.locator('#main').getByRole('status').first()).toContainText('copied');
  const rows = await sql<{ version_id: string; source: string; item_id: string }[]>`
    select version_id, source, item_id from pulls where id > ${before} and item_type = 'system'`;
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    item_id: sys.id,
    version_id: sys.current_version_id,
    source: 'copy',
  });
});

test('export a format by copy and by download, each logs an export pull', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const sys = await systemId('ledger');
  await page.goto('/s/ledger/export', { waitUntil: 'networkidle' });
  const main = page.locator('#main');
  await expect(main.getByTestId('credit-line')).toContainText('https://1press.com/s/ledger');
  await expectNoSeriousA11y(page);

  const before = await maxPullId();
  await main.getByRole('tab', { name: 'Tailwind' }).click();
  await expect(main.getByRole('region', { name: 'tailwind.config.js preview' })).toContainText(
    '1press.com/s/ledger',
  );
  await main.getByTestId('export-copy').click();
  await expect(main.getByText('tailwind.config.js copied.')).toBeVisible();

  const download = page.waitForEvent('download');
  await main.getByTestId('export-download').click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('tailwind.config.js');

  await expect
    .poll(async () => {
      const r = await sql<{ c: string }[]>`
        select count(*) as c from pulls where id > ${before} and item_type = 'system'
          and source = 'export' and version_id = ${sys.current_version_id}`;
      return Number(r[0]?.c ?? 0);
    })
    .toBe(2);
});

test('a member forks a system; the fork credits the original and both show it', async ({
  browser,
}) => {
  const handle = await freshMember('fork');
  const ctx = await browser.newContext();
  await signInAs(ctx, handle);
  const page = await ctx.newPage();
  await page.goto('/s/ledger');
  await page.locator('#main').getByRole('button', { name: 'Fork' }).click();
  await page.waitForURL(/\/s\/ledger-.*\?forked=1/);
  const forkSlug = new URL(page.url()).pathname.split('/').pop()!;

  const [fork] = await sql<{ forked_from: string; visibility: string; source: string }[]>`
    select forked_from, visibility, source from systems where slug = ${forkSlug}`;
  const orig = await systemId('ledger');
  expect(fork).toMatchObject({ forked_from: orig.id, visibility: 'private', source: 'fork' });

  const main = page.locator('#main');
  await expect(main.getByTestId('forked-from')).toContainText('Forked from Ledger');
  await expect(main.getByRole('link', { name: 'Ledger', exact: true }).first()).toBeVisible();

  await page.goto('/s/ledger');
  await expect(page.locator('#main').getByTestId('my-forks')).toContainText('Your fork');

  // Private forks stay private: a visitor neither sees the page nor the fork on the original.
  const anon = await browser.newContext();
  const ap = await anon.newPage();
  await ap.goto('/s/ledger');
  await expect(ap.locator('#main').getByTestId('my-forks')).toHaveCount(0);
  await expect(ap.locator('#main').getByRole('link', { name: forkSlug })).toHaveCount(0);
  await ap.goto(`/s/${forkSlug}`);
  await expect(ap.locator('#main').getByRole('heading', { level: 1, name: 'Ledger' })).toHaveCount(
    0,
  );
  await anon.close();
  await ctx.close();
});

test('a creator creates a system, then publishes a new version', async ({ browser }) => {
  const ctx = await browser.newContext();
  await signInAs(ctx, 'tomas');
  const page = await ctx.newPage();
  const name = `e2e sys ${Date.now().toString(36)}`;
  await page.goto('/studio/systems/new', { waitUntil: 'networkidle' });
  const main = page.locator('#main');
  await main.getByLabel('Name', { exact: true }).fill(name);
  await expect(main.getByTestId('validation')).toContainText('Valid');

  // Live validation catches a bad hex and blocks saving.
  const accent = main.getByLabel('accent light', { exact: true });
  await accent.fill('violet');
  await expect(main.getByTestId('validation')).toContainText('issue');
  await expect(main.getByRole('button', { name: 'Save draft' })).toBeDisabled();
  await accent.fill('#3355cc');
  await expect(main.getByTestId('validation')).toContainText('Valid');

  await main.getByRole('button', { name: 'Publish version 1' }).click();
  await page.waitForURL(/\/studio\/systems\/edit\/.+\?published=1/);
  const id = new URL(page.url()).pathname.split('/').pop()!;
  const [row] = await sql<
    { status: string; slug: string }[]
  >`select status, slug from systems where id = ${id}`;
  expect(row?.status).toBe('review');

  // A curator approves it (status flip), then the creator publishes version 2 directly.
  await sql`update systems set status = 'published' where id = ${id}`;
  await page.goto(`/studio/systems/edit/${id}`, { waitUntil: 'networkidle' });
  await main.getByLabel('Rule 1', { exact: true }).fill('One accent, used once per screen.');
  await main.getByRole('button', { name: 'Publish version 2' }).click();
  await expect(main.getByRole('status').filter({ hasText: 'Version 2 published' })).toBeVisible();

  const versions = await sql<{ version: number; rules: string[] }[]>`
    select version, rules from system_versions where system_id = ${id} order by version`;
  expect(versions.map((v) => v.version)).toEqual([1, 2]);
  expect(versions[1]!.rules[0]).toBe('One accent, used once per screen.');
  const [cur] = await sql<{ v: number }[]>`
    select v.version as v from systems s join system_versions v on v.id = s.current_version_id where s.id = ${id}`;
  expect(cur?.v).toBe(2);

  await page.goto(`/s/${row!.slug}`);
  await expect(page.locator('#main').getByText('Version 2', { exact: true }).first()).toBeVisible();
  await expectNoSeriousA11y(page);
  await ctx.close();
});

test('the editor passes axe', async ({ browser }) => {
  const ctx = await browser.newContext();
  await signInAs(ctx, 'mira');
  const page = await ctx.newPage();
  const [r] = await sql<{ id: string }[]>`select id from systems where slug = 'ledger'`;
  await page.goto(`/studio/systems/edit/${r!.id}`);
  await expect(page.locator('#main').getByRole('heading', { level: 1 })).toContainText('Ledger');
  await expectNoSeriousA11y(page);
  await ctx.close();
});
