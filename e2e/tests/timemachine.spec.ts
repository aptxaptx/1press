import { test, expect } from '@playwright/test';

/** P1-34: the time machine plays the recorded frames, scrubs, jumps to milestones and compares. */
test('plays, scrubs, jumps to a milestone and shows a pixel diff', async ({ page }) => {
  await page.goto('/timemachine');
  await expect(page.getByRole('heading', { level: 1, name: 'Time machine' })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);

  const frame = page.getByTestId('tm-frame');
  await expect(frame).toBeVisible();
  await expect
    .poll(() => frame.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
    .toBeGreaterThan(0);
  const first = await frame.getAttribute('data-file');

  await page.getByRole('radio', { name: '60x' }).click();
  await page.getByRole('button', { name: 'Play' }).click();
  await expect.poll(() => frame.getAttribute('data-file')).not.toBe(first);
  await page.getByRole('button', { name: 'Pause' }).click();

  const scrub = page.getByRole('slider', { name: 'Scrub through the build' });
  await scrub.fill('0');
  await expect(frame).toHaveAttribute('data-file', first!);
  const max = Number(await scrub.getAttribute('max'));
  await scrub.fill(String(max));
  await expect(page.getByText(`${max + 1} / ${max + 1}`)).toBeVisible();

  const milestone = page.getByRole('button', { name: /^Jump to / }).first();
  await milestone.click();
  await expect(scrub).not.toHaveValue(String(max));

  await page.getByLabel('Show pixel difference').check();
  await expect(page.getByRole('img', { name: /Pixel difference/ })).toBeVisible();
});

test('filtering by page shows only that page', async ({ page }) => {
  await page.goto('/timemachine');
  const select = page.getByLabel('Page', { exact: true }).first();
  const options = await select.locator('option').allTextContents();
  const target = options.find((o) => o !== 'All pages');
  test.skip(!target, 'only one page captured so far');
  await select.selectOption(target!);
  await expect(page.getByText(new RegExp(`UTC · ${target!.replace(/[/]/g, '\\/')}`))).toBeVisible();
});

test('media route refuses anything but frame and step images', async ({ request }) => {
  expect((await request.get('/timemachine/media/frames/index.txt')).status()).toBe(404);
  expect((await request.get('/timemachine/media/..%2F..%2F.env/x.png')).status()).toBe(404);
});
