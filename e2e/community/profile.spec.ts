import { expect, test } from '@playwright/test';
import { expectNoSeriousA11y, signInAs, sql } from './helpers';

test.afterAll(async () => sql.end());

test('profile shows a seed creator with stats, badges and work', async ({ page }) => {
  await page.goto('/u/mira');
  await expect(page.getByRole('heading', { level: 1, name: 'Mira Okafor' })).toBeVisible();
  await expect(page.getByText('Founding creator #1')).toBeVisible();
  await expect(page.getByText('Total pulls')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Published work' })).toBeVisible();
  const ld = await page.locator('script[type="application/ld+json"]').first().textContent();
  expect(JSON.parse(ld ?? '{}')['@type']).toBe('Person');
  await expectNoSeriousA11y(page);
});

test('a member follows and unfollows a creator', async ({ page, context }) => {
  await signInAs(context, 'lee');
  await sql`delete from follows where creator_id = (select id from profiles where handle = 'tomas') and user_id = (select id from profiles where handle = 'lee')`;
  await page.goto('/u/tomas');
  const btn = page.getByRole('button', { name: 'Follow' });
  await btn.click();
  await expect(page.getByRole('button', { name: 'Following' })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Following' })).toBeVisible();
  await page.getByRole('button', { name: 'Following' }).click();
  await expect(page.getByRole('button', { name: 'Follow' })).toBeVisible();
});

test('unknown handles return 404', async ({ page }) => {
  const res = await page.goto('/u/nobody-here');
  expect(res?.status()).toBe(404);
});
