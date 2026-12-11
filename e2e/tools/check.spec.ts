import { expect, test } from '@playwright/test';

/** P8-08 Taste checker and roast mode: /check and the shared /check/[id] page. */

const MARKER = 'unique-marker-class-7731';
const CODE = `<section class="${MARKER}">
  <span style="text-transform: uppercase; font-size: 11px; letter-spacing: 0.2em">NEW</span>
  <h1 style="font-size: 72px; font-weight: 900; background: linear-gradient(90deg, #6366f1, #a855f7)">Supercharge your workflow</h1>
  <p style="font-size: 17px; color: #c4c4c4; font-weight: 300">Unleash a revolutionary, next-generation platform.</p>
  <button style="padding: 4px 8px; font-size: 13px; outline: none">Get started</button>
</section>`;

test('paste, check, roast, copy the fix prompt, share and open the shared result', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/check');
  await expect(page.getByRole('heading', { level: 1, name: 'Taste checker' })).toBeVisible();
  await expect(page.getByText('is not stored', { exact: false }).first()).toBeVisible();
  const ld = await page.locator('script[type="application/ld+json"]').first().textContent();
  expect(JSON.parse(ld ?? '{}')['@type']).toBe('BreadcrumbList');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/check$/);

  await page.getByRole('textbox', { name: 'Code to check' }).fill(CODE);
  await page.getByRole('button', { name: 'Check', exact: true }).click();

  const score = page.getByTestId('check-score');
  await expect(score).toBeVisible();
  const scoreText = (await score.textContent())?.replace(/\s+/g, '') ?? '';
  expect(scoreText).toMatch(/^\d{1,3}\/100$/);
  expect(Number(scoreText.split('/')[0])).toBeLessThan(90);

  const marks = page.getByTestId('marks');
  await expect(marks.getByRole('heading', { name: 'Marks' })).toBeVisible();
  await expect(marks.getByRole('heading', { level: 3 }).first()).toBeVisible();
  const lesson = marks.getByRole('link', { name: /^(Lesson|Glossary):/ }).first();
  await expect(lesson).toHaveAttribute('href', /^\/(learn|glossary)\//);

  const roastSwitch = page.getByRole('switch', { name: 'Roast mode' });
  await expect(roastSwitch).toHaveAttribute('aria-checked', 'false');
  await roastSwitch.click();
  await expect(roastSwitch).toHaveAttribute('aria-checked', 'true');
  const roast = page.getByTestId('roast');
  await expect(roast).toBeVisible();
  await expect(roast.getByText('Fix:').first()).toBeVisible();
  // Roast lines are about the design, never the person (fixes underneath may say "you").
  const lines = await roast.getByTestId('roast-line').allTextContents();
  expect(lines.length).toBeGreaterThan(0);
  for (const line of lines) expect(line).not.toMatch(/\byou(r)?\b/i);
  await roastSwitch.click();
  await expect(page.getByTestId('marks')).toBeVisible();

  await page.getByLabel('Follow a taste').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Copy fix prompt' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  expect(clip).toContain('1press taste standard');
  expect(clip).toContain('Follow this design system');
  expect(clip).toContain('Fix these, in this order');

  await page.getByRole('button', { name: 'Share result' }).click();
  const open = page.getByRole('link', { name: 'Open shared result' });
  await expect(open).toBeVisible({ timeout: 15_000 });
  await expect(page.getByLabel('Shared link')).toHaveValue(/\/check\/[0-9a-f-]{36}$/);
  await open.click();

  await expect(page).toHaveURL(/\/check\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Shared taste check' })).toBeVisible();
  await expect(page.getByTestId('check-score')).toHaveText(scoreText);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expect(page.getByRole('button', { name: 'Share result' })).toHaveCount(0);
  expect(await page.content()).not.toContain(MARKER);
  await page.getByRole('switch', { name: 'Roast mode' }).click();
  await expect(page.getByTestId('roast')).toBeVisible();
});

test('upload a file and check it in the browser', async ({ page }) => {
  await page.goto('/check');
  await page.getByRole('tab', { name: 'Upload a file' }).click();
  await page.getByLabel('File to check').setInputFiles({
    name: 'styles.css',
    mimeType: 'text/css',
    buffer: Buffer.from(
      '.btn { font-size: 13px; padding: 3px 7px; outline: none; box-shadow: 0 0 60px #a855f7; }\n.h { font-size: 61px; font-weight: 900; }',
    ),
  });
  await expect(page.getByTestId('check-score')).toBeVisible();
  await expect(page.getByText('Read as CSS.')).toBeVisible();
});

test('URL mode refuses private addresses', async ({ page }) => {
  await page.goto('/check');
  await page.getByRole('tab', { name: 'Check a URL' }).click();
  await page.getByRole('textbox', { name: 'Page URL' }).fill('http://127.0.0.1/admin');
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(page.getByRole('form', { name: 'Taste checker' }).getByRole('alert')).toHaveText(
    'Private and local addresses cannot be checked.',
  );
  await expect(page.getByTestId('check-score')).toHaveCount(0);
});

test('unknown shared checks return 404', async ({ page }) => {
  // The root loading.tsx streams the response, so Next sends a soft 404 (status 200, noindex,
  // not-found UI). Assert the not-found page rather than the status.
  await page.goto('/check/00000000-0000-4000-8000-000000000000');
  await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(/score/i);
  expect(await page.content()).toContain('NEXT_HTTP_ERROR_FALLBACK;404');
});
