import { test, expect, type Page } from '@playwright/test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const URI = 'ui://1press/cards-v1.html';

async function load(baseURL: string) {
  const client = new Client({ name: 'chatgpt-widget-test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${baseURL}/mcp`)));
  const res = await client.readResource({ uri: URI });
  const html = (res.contents[0] as { text: string }).text;
  const search = await client.callTool({
    name: 'search_patterns',
    arguments: { query: 'pricing page' },
  });
  const slug = (search.structuredContent as { items: { slug: string }[] }).items[0]!.slug;
  const pattern = await client.callTool({ name: 'get_pattern', arguments: { id: slug } });
  await client.close();
  return {
    html,
    search: search.structuredContent,
    pattern: pattern.structuredContent as { title: string; prompt: string },
  };
}

async function clipboard(page: Page) {
  return page.evaluate(() => navigator.clipboard.readText());
}

test('ChatGPT: renders search cards and copies a prompt through callTool', async ({
  page,
  context,
  baseURL,
}) => {
  const { html, search, pattern } = await load(baseURL!);
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
    origin: 'https://widget.test',
  });
  await page.addInitScript(
    ([output, prompt]) => {
      const calls: unknown[] = [];
      (window as unknown as { __calls: unknown[] }).__calls = calls;
      (window as unknown as { openai: unknown }).openai = {
        toolOutput: output,
        theme: 'light',
        notifyIntrinsicHeight: () => undefined,
        callTool: async (name: string, args: unknown) => {
          calls.push({ name, args });
          return { structuredContent: { prompt } };
        },
      };
    },
    [search, pattern.prompt] as const,
  );
  await page.route('https://widget.test/', (r) =>
    r.fulfill({ contentType: 'text/html', body: html }),
  );
  await page.goto('https://widget.test/');
  const cards = page.locator('article.card');
  await expect(cards.first()).toBeVisible();
  expect(await cards.count()).toBeGreaterThan(0);
  await expect(cards.first().locator('.credit')).toContainText('1press');
  await cards.first().getByRole('button', { name: 'Copy prompt' }).click();
  await expect(cards.first().locator('.toast')).toHaveText(
    'Prompt copied. Paste it into your AI tool.',
  );
  expect(await clipboard(page)).toBe(pattern.prompt);
  const calls = await page.evaluate(
    () => (window as unknown as { __calls: { name: string }[] }).__calls,
  );
  expect(calls[0]!.name).toBe('get_pattern');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/widget-cards.png` });
});

test('MCP Apps host: handshake, tool result, dark theme, detail card', async ({
  page,
  context,
  baseURL,
}) => {
  const { html, pattern } = await load(baseURL!);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setContent('<iframe id="app" style="width:600px;height:800px;border:0"></iframe>');
  await page.evaluate(
    ([doc, result]) => {
      const frame = document.getElementById('app') as HTMLIFrameElement;
      const seen: string[] = [];
      (window as unknown as { __seen: string[] }).__seen = seen;
      window.addEventListener('message', (e) => {
        const m = e.data as { id?: number; method?: string };
        if (!m || !m.method) return;
        seen.push(m.method);
        const target = frame.contentWindow!;
        if (m.method === 'ui/initialize') {
          target.postMessage(
            {
              jsonrpc: '2.0',
              id: m.id,
              result: { protocolVersion: '2026-01-26', hostContext: { theme: 'dark' } },
            },
            '*',
          );
        } else if (m.method === 'ui/notifications/initialized') {
          target.postMessage(
            {
              jsonrpc: '2.0',
              method: 'ui/notifications/tool-result',
              params: { content: [], structuredContent: result },
            },
            '*',
          );
        }
      });
      frame.srcdoc = doc;
    },
    [html, pattern] as const,
  );
  const app = page.frameLocator('#app');
  await expect(app.locator('article.detail h3')).toHaveText(pattern.title);
  await expect(app.locator('.swatch').first()).toBeVisible();
  await expect(app.locator('html')).toHaveAttribute('data-theme', 'dark');
  await app.getByRole('button', { name: 'Copy prompt' }).click();
  await expect(app.locator('.detail .toast')).toContainText('Prompt copied');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/widget-detail.png` });
  const seen = await page.evaluate(() => (window as unknown as { __seen: string[] }).__seen);
  expect(seen).toEqual(
    expect.arrayContaining([
      'ui/initialize',
      'ui/notifications/initialized',
      'ui/notifications/size-changed',
    ]),
  );
});
