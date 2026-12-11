import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createDb } from '@1press/db';

const sql = createDb(process.env.DATABASE_URL ?? 'postgres://postgres@127.0.0.1:54322/onepress', 2);
test.afterAll(async () => sql.end());

const serious = (r: { violations: { impact?: string | null }[] }) =>
  r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');

async function onePattern() {
  const [p] = await sql<{ id: string; slug: string }[]>`
    select id, slug from patterns where status = 'published' order by featured_at desc nulls last, slug limit 1`;
  if (!p) throw new Error('seed has no published pattern');
  return p;
}

const pullCount = async (id: string) =>
  Number(
    (
      await sql`select count(*)::int as n from pulls where item_type = 'pattern' and item_id = ${id}`
    )[0]!.n,
  );

test('Copy prompt writes exactly one pull and the count updates', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const p = await onePattern();
  await page.goto(`/p/${p.slug}`, { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Why it works' })).toBeVisible();

  const before = await pullCount(p.id);
  const shown = Number((await page.getByTestId('pull-count').innerText()).replace(/\D/g, ''));

  await page.getByRole('radio', { name: 'Cursor' }).check();
  const posted = page.waitForResponse((r) => r.url().endsWith('/api/pulls') && r.ok());
  await page.getByRole('button', { name: 'Copy prompt for Cursor' }).click();
  await posted;

  await expect(page.getByText('Prompt copied').first()).toBeVisible();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  expect(clip).toContain(`https://1press.com/p/${p.slug}`);
  await expect(page.getByTestId('pull-count')).toHaveText(new RegExp(`^${shown + 1} pull`));
  expect(await pullCount(p.id)).toBe(before + 1);

  const [row] = await sql`select source, client, user_id from pulls
    where item_type = 'pattern' and item_id = ${p.id} order by id desc limit 1`;
  expect(row).toMatchObject({ source: 'copy', client: 'cursor', user_id: null });

  expect(serious(await new AxeBuilder({ page }).analyze())).toEqual([]);
});

test('pulls API rejects junk and unknown items', async ({ request }) => {
  expect(
    (await request.post('/api/pulls', { data: { itemType: 'pattern', itemId: 'x' } })).status(),
  ).toBe(400);
  expect(
    (
      await request.post('/api/pulls', {
        data: { itemType: 'pattern', itemId: '00000000-0000-4000-8000-000000000000' },
      })
    ).status(),
  ).toBe(404);
  expect(
    (
      await request.post('/api/pulls', {
        data: {
          itemType: 'pattern',
          itemId: '00000000-0000-4000-8000-000000000000',
          source: 'mcp',
        },
      })
    ).status(),
  ).toBe(400);
});

test('screen page opens from the library and links tags to hubs and filtered views', async ({
  page,
}) => {
  await page.goto('/library?type=pricing', { waitUntil: 'networkidle' });
  const href = await page.locator('main article a[href^="/screens/"]').first().getAttribute('href');
  expect(href).toMatch(/^\/screens\/[0-9a-f-]{36}$/);
  await page.goto(href!, { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // Screen types and UI elements link to their SEO hubs (P5-07); colors to a filtered view.
  const elementLinks = page.locator('a[href^="/ui-elements/"]');
  expect(await elementLinks.count()).toBeGreaterThan(0);
  await expect(page.locator('a[href^="/library?color="]').first()).toBeVisible();
  await expect(page.getByRole('link', { name: /^Pricing$/ }).first()).toHaveAttribute(
    'href',
    '/examples/pricing',
  );
  expect(serious(await new AxeBuilder({ page }).analyze())).toEqual([]);
});

test('Pattern comments live on their own page, linked from the pattern', async ({ page }) => {
  const p = await onePattern();
  await page.goto(`/p/${p.slug}`);
  await page.getByRole('link', { name: 'Comments and discussion' }).click();
  await expect(page).toHaveURL(new RegExp(`/p/${p.slug}/comments$`));
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: /^Comments/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sign in' }).last()).toHaveAttribute(
    'href',
    new RegExp(`next=${encodeURIComponent(`/p/${p.slug}/comments`)}`),
  );
  expect(serious(await new AxeBuilder({ page }).analyze())).toEqual([]);
});

test('why points link glossary terms once per page', async ({ page }) => {
  await page.goto('/p/chatgpt-pricing-monochrome-four-cards-segmented');
  const why = page.locator('section', { has: page.getByRole('heading', { name: 'Why it works' }) });
  const links = why.locator('a[href^="/glossary/"]');
  expect(await links.count()).toBeGreaterThan(0);
  const hrefs = await links.evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  expect(new Set(hrefs).size).toBe(hrefs.length);
});
