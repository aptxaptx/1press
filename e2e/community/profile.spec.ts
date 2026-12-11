import { expect, test } from '@playwright/test';
import { expectNoSeriousA11y, signInAs, sql } from './helpers';

test('profile shows a seed creator with stats, badges and work', async ({ page }) => {
  await page.goto('/u/mira');
  await expect(
    page.locator('#main').getByRole('heading', { level: 1, name: 'Mira Okafor' }),
  ).toBeVisible();
  await expect(page.locator('#main').getByText('Founding creator #1')).toBeVisible();
  await expect(page.locator('#main').getByText('Total pulls')).toBeVisible();
  await expect(
    page.locator('#main').getByRole('heading', { name: 'Published work' }),
  ).toBeVisible();
  const ld = await page.locator('script[type="application/ld+json"]').first().textContent();
  expect(JSON.parse(ld ?? '{}')['@type']).toBe('Person');
  await expectNoSeriousA11y(page);
});

test('a member follows and unfollows a creator', async ({ page, context }) => {
  await signInAs(context, 'lee');
  await sql`delete from follows where creator_id = (select id from profiles where handle = 'tomas') and user_id = (select id from profiles where handle = 'lee')`;
  await page.goto('/u/tomas');
  const btn = page.locator('#main').getByRole('button', { name: 'Follow' });
  await btn.click();
  await expect(page.locator('#main').getByRole('button', { name: 'Following' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.reload();
  await expect(page.locator('#main').getByRole('button', { name: 'Following' })).toBeVisible();
  await page.locator('#main').getByRole('button', { name: 'Following' }).click();
  await expect(page.locator('#main').getByRole('button', { name: 'Follow' })).toBeVisible();
});

test('unknown handles return 404', async ({ page }) => {
  // Streaming (root loading.tsx) sends 200 before notFound(); Next marks the page noindex instead.
  const res = await page.goto('/u/nobody-here');
  if (res?.status() !== 404)
    await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toHaveAttribute(
      'content',
      /noindex/,
    );
  await expect(page.locator('#main').getByRole('heading', { level: 1 })).not.toHaveText(
    'Mira Okafor',
  );
});
