import { test, expect } from '@playwright/test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { execFileSync } from 'node:child_process';

type Text = { type: string; text?: string };
const textOf = (r: { content?: unknown }) =>
  ((r.content as Text[]) ?? []).map((c) => c.text ?? '').join('\n');

async function connect(baseURL: string) {
  const client = new Client({ name: 'claude-code', version: '2.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${baseURL}/mcp`)));
  return client;
}

test('lists tools, searches patterns, gets one and logs an mcp pull', async ({ baseURL }) => {
  const client = await connect(baseURL!);
  const { tools } = await client.listTools();
  const names = tools.map((t) => t.name).sort();
  for (const n of [
    'search_screens',
    'search_patterns',
    'get_pattern',
    'search_systems',
    'get_system',
    'get_principle',
  ]) {
    expect(names).toContain(n);
  }
  for (const t of tools) expect(t.annotations?.readOnlyHint, t.name).toBe(t.name !== 'press');

  const search = await client.callTool({
    name: 'search_patterns',
    arguments: { query: 'pricing page with yearly toggle' },
  });
  expect(search.isError).toBeFalsy();
  const items = (search.structuredContent as { items: { slug: string }[] }).items;
  expect(items.length).toBeGreaterThan(0);
  const slug = items[0]!.slug;

  const got = await client.callTool({ name: 'get_pattern', arguments: { id: slug } });
  expect(got.isError).toBeFalsy();
  const body = textOf(got);
  expect(body).toContain('## Why it works');
  expect(body).toContain(`http://127.0.0.1:3002/p/${slug}`);

  const sys = await client.callTool({
    name: 'get_system',
    arguments: { id: 'linear-inspired', format: 'claude-md' },
  });
  expect(textOf(sys)).toContain('1press');

  const check = await client.callTool({
    name: 'check_taste',
    arguments: { code: '<h1 style="outline:none">🚀 Go</h1>' },
  });
  expect(check.isError).toBeFalsy();
  expect(textOf(check)).toContain('Taste score:');

  const pressPreview = await client.callTool({
    name: 'press',
    arguments: { url: 'https://example.com', taste: 'linear' },
  });
  expect(
    (pressPreview.structuredContent as { needs_confirmation: boolean }).needs_confirmation,
  ).toBe(true);
  await client.close();

  const admin =
    process.env.TEST_DATABASE_ADMIN_URL || 'postgres://postgres@127.0.0.1:54322/postgres';
  const url = admin.replace(/\/[^/]*$/, '/onepress_mcp_e2e');
  const count = () =>
    Number(
      execFileSync('psql', [
        url,
        '-Atc',
        "select count(*) from pulls where source = 'mcp' and client = 'claude-code'",
      ])
        .toString()
        .trim(),
    );
  await expect.poll(count, { timeout: 5_000 }).toBeGreaterThanOrEqual(2);
});
