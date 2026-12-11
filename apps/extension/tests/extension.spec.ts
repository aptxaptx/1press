/**
 * P7-08: load the built, unpacked extension in Chromium and drive its popup.
 * The popup page is opened directly at chrome-extension://<id>/popup.html?url=<site>, and the
 * 1press API is mocked with context.route, so the test needs no server and no network.
 */
import { test as base, expect, chromium, type BrowserContext, type Route } from '@playwright/test';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const BASE = 'https://1press.com';

/** Chromium's id for an unpacked extension: sha256 of its absolute path, hex mapped to a to p. */
function unpackedId(path: string): string {
  const hex = createHash('sha256').update(realpathSync(path)).digest('hex').slice(0, 32);
  return [...hex].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
}

const test = base.extend<{ context: BrowserContext; popup: (site: string) => string }>({
  // eslint-disable-next-line no-empty-pattern
  context: async ({}, use) => {
    if (!existsSync(join(dist, 'manifest.json'))) throw new Error('Run the build first');
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium', // the new headless mode, which loads extensions
      args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
    });
    await use(context);
    await context.close();
  },
  // eslint-disable-next-line no-empty-pattern
  popup: async ({}, use) => {
    const id = unpackedId(dist);
    await use(
      (site) => `chrome-extension://${id}/popup.html?${new URLSearchParams({ url: site })}`,
    );
  },
});

const card = {
  domain: 'stripe.com',
  status: 'done',
  fresh: true,
  error: null,
  card: {
    summary: 'Confident and precise, with a deep indigo accent on a calm white page.',
    score: 84,
    palette: [
      { hex: '#635bff', label: 'Accent' },
      { hex: '#0a2540', label: 'Ink' },
      { hex: '#ffffff', label: 'Canvas' },
      { hex: '#f6f9fc', label: 'Surface' },
    ],
    type: { head: { family: 'Söhne', weight: 500 }, body: 'Söhne', sizes: [14, 16, 20, 48] },
    rhythm: { grid: 4, radius: 8, density: 'airy' },
    taste: { id: 'stripe', label: 'Stripe' },
  },
};

const ok = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

test('manifest asks for activeTab and the 1press origin only', () => {
  const m = JSON.parse(readFileSync(join(dist, 'manifest.json'), 'utf8'));
  expect(m.manifest_version).toBe(3);
  expect(m.permissions).toEqual(['activeTab']);
  expect(m.host_permissions).toEqual([`${BASE}/*`]);
  expect(m.content_scripts).toBeUndefined();
  expect(m.background).toBeUndefined();
  expect(m.optional_permissions).toBeUndefined();
  expect(m.web_accessible_resources).toBeUndefined();
});

test('shows the Taste DNA card and saves the page to 1press', async ({ context, popup }) => {
  const seen: string[] = [];
  await context.route(`${BASE}/**`, (route) => {
    const url = route.request().url();
    seen.push(url);
    if (url === `${BASE}/api/press/dna/stripe.com`) return ok(route, card);
    return route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>1press</h1>' });
  });

  const page = await context.newPage();
  await page.goto(popup('https://www.stripe.com/pricing#plans'));

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('stripe.com');
  await expect(page.locator('#summary')).toHaveText(card.card.summary);
  await expect(page.locator('#swatches li')).toHaveCount(4);
  await expect(page.locator('#swatches li').first()).toContainText('#635bff');
  await expect(page.locator('#facts')).toContainText('Söhne 500');
  await expect(page.locator('#facts')).toContainText('4px');
  await expect(page.locator('#facts')).toContainText('Stripe');
  await expect(page.locator('#score-value')).toHaveText('84');
  await expect(page.locator('#credit')).toContainText('credited to stripe.com');

  const full = page.getByRole('link', { name: 'Open the full card' });
  await expect(full).toHaveAttribute('href', `${BASE}/dna/stripe.com`);

  // Save keeps the exact page (minus the fragment); the card is keyed by the bare domain.
  const save = page.getByRole('link', { name: 'Save to 1press' });
  const target = `${BASE}/submit?url=${encodeURIComponent('https://www.stripe.com/pricing')}`;
  await expect(save).toHaveAttribute('href', target);
  await expect(save).toHaveAttribute('target', '_blank');
  const [tab] = await Promise.all([context.waitForEvent('page'), save.click()]);
  await tab.waitForLoadState();
  expect(tab.url()).toBe(target);

  // Only the 1press origin was contacted: the API, then the save page.
  expect(seen.every((u) => u.startsWith(`${BASE}/`))).toBe(true);
});

test('queues a missing card through its page, then shows it', async ({ context, popup }) => {
  let api = 0;
  let queued = false;
  await context.route(`${BASE}/**`, (route) => {
    const url = route.request().url();
    if (url === `${BASE}/dna/linear.app`) {
      queued = true;
      return route.fulfill({ status: 200, contentType: 'text/html', body: '<p>reading</p>' });
    }
    api += 1;
    if (!queued) return ok(route, { error: 'not_found' }, 404);
    if (api < 3) return ok(route, { domain: 'linear.app', status: 'capturing', fresh: false });
    return ok(route, { ...card, domain: 'linear.app' });
  });

  const page = await context.newPage();
  await page.goto(popup('https://linear.app/'));
  await expect(page.locator('#state-lead')).toHaveText('Reading the taste of linear.app.');
  await expect(page.locator('#card')).toBeVisible({ timeout: 10_000 });
  expect(queued).toBe(true);
  await expect(page.locator('#score-value')).toHaveText('84');
});

test('a done card without its fields links to the full card', async ({ context, popup }) => {
  await context.route(`${BASE}/**`, (route) =>
    ok(route, { domain: 'arc.net', status: 'done', fresh: true, error: null }),
  );
  const page = await context.newPage();
  await page.goto(popup('https://arc.net/'));
  await expect(page.locator('#state-lead')).toHaveText('The card is ready.');
  await expect(page.getByRole('link', { name: 'Open the full card' })).toHaveAttribute(
    'href',
    `${BASE}/dna/arc.net`,
  );
});

test('browser pages get a calm message and no server call', async ({ context, popup }) => {
  let calls = 0;
  await context.route(`${BASE}/**`, (route) => {
    calls += 1;
    return route.abort();
  });
  const page = await context.newPage();
  await page.goto(popup('chrome://extensions'));
  await expect(page.locator('#state-lead')).toHaveText('1press can only read public websites.');
  await expect(page.getByRole('link', { name: 'Save to 1press' })).toBeHidden();
  expect(calls).toBe(0);
});

test('an unreachable 1press shows a retry that recovers', async ({ context, popup }) => {
  let up = false;
  await context.route(`${BASE}/**`, (route) => (up ? ok(route, card) : route.abort()));
  const page = await context.newPage();
  await page.goto(popup('https://stripe.com'));
  await expect(page.locator('#state-lead')).toHaveText('We could not reach 1press.');
  up = true;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('#score-value')).toHaveText('84');
});

for (const scheme of ['light', 'dark'] as const) {
  test(`renders in ${scheme} mode`, async ({ context, popup }, info) => {
    await context.route(`${BASE}/**`, (route) => ok(route, card));
    const page = await context.newPage();
    await page.setViewportSize({ width: 360, height: 600 });
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto(popup('https://stripe.com'));
    await expect(page.locator('#card')).toBeVisible();
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bg).toBe(scheme === 'light' ? 'rgb(243, 242, 250)' : 'rgb(20, 19, 42)');
    await page.locator('.popup').screenshot({ path: info.outputPath(`popup-${scheme}.png`) });
  });
}
