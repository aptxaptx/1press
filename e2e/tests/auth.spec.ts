import { test, expect } from '@playwright/test';

/**
 * P1-30: sign in with the dev magic link mock, save an item, create an API key and use it
 * against the Rust service's /v1 API (MCP_API_URL, default http://127.0.0.1:8787).
 */
const API = process.env.MCP_API_URL ?? 'http://127.0.0.1:8787';

test('magic link sign-in, account pages, API key works against /v1, sign out', async ({
  page,
  request,
}) => {
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;

  await page.goto('/me/keys');
  await expect(page).toHaveURL(/\/signin\?next=%2Fme%2Fkeys/);
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in to 1press' })).toBeVisible();

  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(page.getByRole('status')).toContainText(email);
  await page.getByTestId('dev-magic-link').click();

  await expect(page).toHaveURL(/\/me\/keys$/);
  await expect(page.getByRole('heading', { level: 1, name: 'API keys' })).toBeVisible();
  await expect(page.getByRole('banner').getByRole('link', { name: 'Account' })).toBeVisible();

  await page.getByLabel('New key name').fill('e2e key');
  await page.getByRole('button', { name: 'Create key' }).click();
  const key = (await page.getByTestId('new-api-key').textContent())!.trim();
  expect(key).toMatch(/^1p_[A-Za-z0-9]{8}_/);
  await expect(page.getByRole('row').filter({ hasText: 'e2e key' })).toBeVisible();

  const ok = await request.get(`${API}/v1/search?q=pricing`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  expect(ok.status()).toBe(200);
  const wrong = await request.get(`${API}/v1/search?q=pricing`, {
    headers: { Authorization: `Bearer ${key.slice(0, -2)}xx` },
  });
  expect(wrong.status()).toBe(401);

  await page
    .getByRole('row')
    .filter({ hasText: 'e2e key' })
    .getByRole('button', { name: 'Revoke e2e key' })
    .click();
  await expect(page.getByText('No active keys.')).toBeVisible();
  const revoked = await request.get(`${API}/v1/search?q=pricing`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  expect(revoked.status()).toBe(401);

  await page.goto('/me');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Hello');
  await page.goto('/me/saved');
  await expect(page.getByRole('heading', { level: 2, name: 'Nothing saved yet' })).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/me');
  await expect(page).toHaveURL(/\/signin/);
});

test('a forged or expired magic link does not sign anyone in', async ({ page }) => {
  await page.goto('/auth/confirm?mock=ZGV2QDFwcmVzcy5jb20.1.forged&next=/me');
  await expect(page).toHaveURL(/\/signin\?.*error=link/);
  await expect(page.getByText('That link expired or was already used.')).toBeVisible();
});

test('sign-in never redirects off site', async ({ page }) => {
  await page.goto('/signin?next=//evil.example');
  await expect(page.locator('input[name="next"]')).toHaveValue('/me');
});
