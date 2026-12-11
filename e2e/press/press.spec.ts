/**
 * Press my app journeys (P2-05 to P2-09): URL and screenshot presses, progress states, the result
 * page (keyboard slider, Copy prompt logs a pull), share cards and meta, and Taste DNA.
 */
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { closeDb, db, FIXTURE, pngSize, resetPresses } from './helpers';

test.describe.configure({ mode: 'serial' });

async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
}

let resultUrl = '';

test.beforeAll(resetPresses);
test.afterAll(closeDb);

test('press page is accessible and validates the URL', async ({ page }) => {
  await page.goto('/press');
  await expect(page.getByRole('heading', { level: 1, name: 'Press my app' })).toBeVisible();
  await axe(page);
  await page.getByRole('textbox', { name: 'Your app' }).fill('http://10.0.0.1/admin');
  await page.getByRole('button', { name: 'Press', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
});

test('a URL press shows progress, then the result', async ({ page }) => {
  await page.goto('/press');
  await page.getByRole('textbox', { name: 'Your app' }).fill(FIXTURE);
  await page.getByText('Stripe-inspired').first().click();
  const t0 = Date.now();
  await page.getByRole('button', { name: 'Press', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Press progress' })).toBeVisible();
  await page.waitForURL(/\/r\/[0-9a-f-]{36}$/, { timeout: 30_000 });
  expect(Date.now() - t0).toBeLessThan(30_000);
  resultUrl = new URL(page.url()).pathname;
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Stripe-inspired taste');
  await expect(page.getByText('Taste score')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What holds it back' })).toBeVisible();
  await axe(page);
});

test('before and after slider works from the keyboard', async ({ page }) => {
  await page.goto(resultUrl);
  const slider = page.getByRole('slider', { name: 'Compare before and after' });
  await slider.focus();
  await page.keyboard.press('Home');
  await expect(slider).toHaveValue('0');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(slider).toHaveValue('2');
  await page.keyboard.press('End');
  await expect(slider).toHaveValue('100');
});

test('Copy prompt copies and logs a pull', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const id = resultUrl.split('/').pop()!;
  const before = await db()`select count(*)::int as n from public.pulls where item_id = ${id}`;
  await page.goto(resultUrl);
  await page.getByRole('button', { name: 'Copy prompt' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  expect(clip.length).toBeGreaterThan(200);
  await expect
    .poll(
      async () =>
        (await db()`select count(*)::int as n from public.pulls where item_id = ${id}`)[0]!.n,
    )
    .toBe(before[0]!.n + 1);
});

test('share cards have the right size, stay under 1 MB, and meta is valid for X', async ({
  page,
  request,
}) => {
  const sizes = { x: [1200, 628], linkedin: [1200, 627], instagram: [1080, 1080] } as const;
  for (const [format, [w, h]] of Object.entries(sizes)) {
    const res = await request.get(`${resultUrl}/card/${format}`);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toBe('image/png');
    const body = await res.body();
    expect(body.length).toBeLessThan(1024 * 1024);
    expect(pngSize(body)).toEqual({ width: w, height: h });
  }
  await page.goto(resultUrl);
  const meta = (sel: string) => page.locator(sel).getAttribute('content');
  expect(await meta('meta[name="twitter:card"]')).toBe('summary_large_image');
  expect(await meta('meta[name="twitter:image"]')).toMatch(/\/card\/x$/);
  expect(await meta('meta[property="og:image"]')).toMatch(/^https?:\/\/.+\/card\/x$/);
  expect(await meta('meta[property="og:image:width"]')).toBe('1200');
  expect(await meta('meta[property="og:title"]')).toContain('Stripe-inspired');
  expect(await page.locator('meta[name="robots"]').count()).toBe(0);
});

test('a screenshot press returns the same shape of result', async ({ page }) => {
  const shot = await (async () => {
    const p = await page.context().newPage();
    await p.goto(FIXTURE);
    const b = await p.screenshot();
    await p.close();
    return b;
  })();
  await page.goto('/press');
  await page.setInputFiles('#press-file', {
    name: 'my-app.png',
    mimeType: 'image/png',
    buffer: shot,
  });
  await expect(page.getByText('my-app.png')).toBeVisible();
  await page.getByText('Linear-inspired').first().click();
  await page.getByRole('button', { name: 'Press', exact: true }).click();
  await page.waitForURL(/\/r\/[0-9a-f-]{36}$/, { timeout: 30_000 });
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Your screenshot');
  await expect(page.getByText('Taste score')).toBeVisible();
  await expect(page.getByRole('slider', { name: 'Compare before and after' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy prompt' })).toBeVisible();
});

test('uploads are limited by type', async ({ request }) => {
  const res = await request.post('/api/press', {
    headers: { accept: 'application/json' },
    multipart: {
      taste: 'linear',
      file: { name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('<svg></svg>') },
    },
  });
  expect(res.status()).toBe(400);
  expect((await res.json()).field).toBe('file');
});

test('the fourth anonymous press of the day asks to sign up', async ({ page, request }) => {
  // Two presses so far today; one more is allowed, then the limit applies. Cache hits are free.
  for (const taste of ['things', 'arc']) {
    await request.post('/api/press', {
      headers: { accept: 'application/json' },
      multipart: { url: `${FIXTURE}?v=${taste}`, taste },
    });
  }
  await page.goto('/press');
  await expect(page.getByRole('heading', { name: /free presses/i })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sign up free' })).toBeVisible();
});

test('Taste DNA card for a fixture domain', async ({ page, request }) => {
  await db()`delete from public.taste_dna where domain = 'ledgerly.example'`;
  const go = await request.get('/dna/go?site=https://www.Ledgerly.example/pricing', {
    maxRedirects: 0,
  });
  expect(go.status()).toBe(303);
  expect(go.headers().location).toBe('/dna/ledgerly.example');
  await page.goto('/dna/ledgerly.example');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('ledgerly.example');
  await expect(page.getByRole('heading', { name: 'Palette' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('#3366ff')).toBeVisible();
  await expect(page.getByRole('heading', { name: /Closest taste/ })).toBeVisible();
  await axe(page);
  expect(await page.locator('meta[property="og:image"]').getAttribute('content')).toMatch(
    /\/dna\/ledgerly\.example\/card$/,
  );
  const card = await request.get('/dna/ledgerly.example/card');
  expect(card.status()).toBe(200);
  expect(pngSize(await card.body())).toEqual({ width: 1200, height: 628 });
});
