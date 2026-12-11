import { expect, test, type Page } from '@playwright/test';

/** Learn (P8-11, P8-13, P8-14). Each test starts with empty localStorage (fresh context). */

const LESSON = '/learn/foundations/visual-hierarchy';

function lessonRow(page: Page, title: string) {
  return page.locator('li').filter({ has: page.getByRole('link', { name: title, exact: true }) });
}

test('answer the quiz, the lesson completes and shows a tick on /learn after reload', async ({
  page,
}) => {
  await page.goto(LESSON);
  await expect(page.getByRole('heading', { level: 1, name: 'Visual hierarchy' })).toBeVisible();

  const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
  const types = ld.map((t) => (JSON.parse(t) as { '@type': string })['@type']);
  expect(types).toEqual(expect.arrayContaining(['Article', 'BreadcrumbList']));

  await page
    .getByRole('button', { name: 'Keep Submit filled and turn Reset into a quiet text button' })
    .click();
  await expect(page.getByText('Correct.').first()).toBeVisible();
  await page
    .getByRole('button', { name: /The difference is too small for the eye to notice/ })
    .click();
  await expect(page.getByText(/Lesson complete\. Quiz score 100%/)).toBeVisible();

  await page.goto('/learn');
  await page.reload();
  await expect(lessonRow(page, 'Visual hierarchy')).toContainText('Completed');
  await expect(lessonRow(page, 'Grids')).not.toContainText('Completed');
});

test('mark complete without the quiz', async ({ page }) => {
  await page.goto('/learn/foundations/grids');
  await page.getByRole('button', { name: 'Mark complete' }).click();
  await expect(page.getByText(/Lesson complete/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Mark complete' })).toHaveCount(0);

  await page.goto('/learn/foundations');
  await expect(page.getByText(/1 of \d+ done/).first()).toBeVisible();
});

test('the daily drill updates the streak', async ({ page }) => {
  await page.goto('/learn/drills');
  await expect(page.getByTestId('drill-streak')).toContainText('0 days');
  await page.getByRole('button', { name: 'Choose version A' }).click();
  await expect(page.getByText(/Version [AB] is better\./)).toBeVisible();
  await expect(page.getByTestId('drill-streak')).toContainText('1 day');

  await page.reload();
  await expect(page.getByTestId('drill-streak')).toContainText('1 day');
  await page.goto('/learn');
  await expect(page.getByText('Drill streak')).toBeVisible();
});

test('a glossary term opens from a lesson link', async ({ page }) => {
  await page.goto(LESSON);
  const link = page.locator('article a[href^="/glossary/"]').first();
  const href = await link.getAttribute('href');
  expect(href).toBeTruthy();
  await link.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(ld.map((t) => (JSON.parse(t) as { '@type': string })['@type'])).toContain('DefinedTerm');
});

for (const path of [
  LESSON,
  '/learn/platforms/web',
  '/learn/platforms/accessibility',
  '/learn/ai-era/ai-default-look',
]) {
  test(`no glossary term is linked twice on ${path}`, async ({ page }) => {
    await page.goto(path);
    const hrefs = await page
      .locator('article a[href^="/glossary/"]')
      .evaluateAll((els) => els.map((e) => e.getAttribute('href')));
    expect(hrefs.length).toBeGreaterThan(0);
    const dupes = hrefs.filter((h, i) => hrefs.indexOf(h) !== i);
    expect(dupes).toEqual([]);
  });
}

test('glossary index lists terms and links to term pages', async ({ page }) => {
  await page.goto('/glossary');
  await expect(page.getByRole('heading', { level: 1, name: 'Design glossary' })).toBeVisible();
  await page.getByRole('link', { name: 'Hierarchy', exact: true }).click();
  await expect(page).toHaveURL(/\/glossary\/hierarchy$/);
  await expect(page.getByRole('link', { name: /Visual hierarchy/ }).first()).toBeVisible();
});
