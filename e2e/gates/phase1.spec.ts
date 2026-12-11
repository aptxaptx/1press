/**
 * Phase 1 gate (P1-37): "A visitor finds a great pricing page in under 10 seconds and pulls it
 * into Claude Code through the MCP."
 * Needs the web app (E2E_BASE_URL, default :3000) and the Rust service (MCP_API_URL, default
 * :8787) on the same database. Run: cd e2e && npx playwright test -c gates/phase1.config.ts
 */
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

test.use({ baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000' });

const MCP = process.env.MCP_API_URL ?? 'http://127.0.0.1:8787';
const DB = process.env.E2E_DATABASE_URL ?? 'postgres://postgres@127.0.0.1:54322/onepress';
const psql = (sql: string) => execFileSync('psql', [DB, '-Atc', sql]).toString().trim();

test('a visitor finds a pricing pattern from the home page in under 10 seconds', async ({
  page,
}) => {
  const start = Date.now();
  await page.goto('/');
  await page.getByRole('button', { name: /Search screens, patterns, apps/ }).click();
  const box = page.getByRole('combobox').or(page.getByRole('searchbox')).first();
  await box.fill('pricing page');
  const result = page
    .getByRole('dialog')
    .getByRole('option')
    .filter({ hasText: /pricing|plan/i })
    .first();
  await expect(result).toBeVisible();
  await result.click();
  await expect(page).toHaveURL(/\/(p|screens)\//);
  // Land on a pattern: either the result was one, or the screen page links to its pattern.
  if (!/\/p\//.test(page.url())) {
    await page.locator('a[href^="/p/"]').first().click();
    await expect(page).toHaveURL(/\/p\//);
  }
  await expect(page.getByRole('heading', { name: 'Why it works' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Copy prompt/ }).first()).toBeVisible();
  const ms = Date.now() - start;
  expect(ms, `took ${ms} ms`).toBeLessThan(10_000);
});

test('Claude Code pulls a pricing pattern through the MCP: prompt, credit, logged pull', async () => {
  const client = new Client({ name: 'claude-code', version: '2.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${MCP}/mcp`)));

  const tools = (await client.listTools()).tools.map((t) => t.name);
  expect(tools).toEqual(expect.arrayContaining(['search_patterns', 'get_pattern']));

  const found = await client.callTool({
    name: 'search_patterns',
    arguments: { query: 'pricing page' },
  });
  const hits = (
    found.structuredContent as { items: { id: string; slug: string; screen_type: string }[] }
  ).items;
  expect(hits.length).toBeGreaterThan(0);
  const pick = hits.find((h) => h.screen_type === 'pricing') ?? hits[0]!;

  const before = Number(
    psql(
      `select count(*) from pulls where item_type = 'pattern' and item_id = '${pick.id}' and source = 'mcp' and client = 'claude-code'`,
    ),
  );
  const got = await client.callTool({ name: 'get_pattern', arguments: { id: pick.slug } });
  const pattern = got.structuredContent as {
    prompt: string;
    credit: { name: string; url: string; source: string; text: string };
  };
  expect(pattern.prompt.length).toBeGreaterThan(100);
  expect(pattern.credit.name).toBeTruthy();
  expect(pattern.credit.source).toContain(`/p/${pick.slug}`);
  const text = JSON.stringify(got.content);
  expect(text).toContain(pattern.credit.name);

  // Pulls are batched every few seconds (section 22).
  await expect
    .poll(
      () =>
        Number(
          psql(
            `select count(*) from pulls where item_type = 'pattern' and item_id = '${pick.id}' and source = 'mcp' and client = 'claude-code'`,
          ),
        ),
      { timeout: 15_000 },
    )
    .toBeGreaterThan(before);
  await client.close();
});
