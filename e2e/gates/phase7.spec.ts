/**
 * Phase 7 gate (P7-10): 1press works inside AI tools.
 * OAuth MCP connect, search, get_pattern, get_my_system; CLI pull; extension save.
 * Run: cd e2e && npx playwright test -c mcp/gate.config.ts
 * Directory submissions (Claude, ChatGPT, Cursor, registries) are human-only (section 39).
 */
import { test, expect, chromium } from '@playwright/test';
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const SAM = '4b1098a3-e3ae-589d-9d46-49e126204398';
const WEB = `http://127.0.0.1:${process.env.MCP_E2E_WEB_PORT || 3002}`;
const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');

test('OAuth connect, then search, get_pattern and get_my_system inside an MCP client', async ({
  page,
  baseURL,
  request,
}) => {
  // What Claude does on 401: discover, register, authorize with PKCE, exchange.
  const challenge401 = await request.post(`${baseURL}/account/mcp`, {
    headers: { accept: 'application/json, text/event-stream' },
    data: {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'claude-ai', version: '1' },
      },
    },
  });
  expect(challenge401.status()).toBe(401);
  const prm = /resource_metadata="([^"]+)"/.exec(
    challenge401.headers()['www-authenticate'] ?? '',
  )![1]!;
  const resource = await (await request.get(prm)).json();
  const asMeta = await (
    await request.get(`${resource.authorization_servers[0]}/.well-known/oauth-authorization-server`)
  ).json();

  const redirect = 'https://claude.ai/api/mcp/auth_callback';
  const reg = await (
    await request.post(asMeta.registration_endpoint, {
      data: {
        redirect_uris: [redirect],
        client_name: 'Claude',
        token_endpoint_auth_method: 'none',
      },
    })
  ).json();
  const verifier = randomBytes(32).toString('base64url');
  const auth = new URL(asMeta.authorization_endpoint);
  auth.search = new URLSearchParams({
    response_type: 'code',
    client_id: reg.client_id,
    redirect_uri: redirect,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    state: 'gate',
    scope: 'read',
    resource: resource.resource,
  }).toString();

  let callback = '';
  page.on('request', (r) => {
    if (r.url().startsWith(redirect)) callback = r.url();
  });
  await page.route(`${redirect}**`, (route) => route.fulfill({ status: 200, body: 'ok' }));
  await page.context().addCookies([{ name: 'op_dev_uid', value: SAM, url: WEB }]);
  await page.goto(auth.toString());
  await page.getByRole('button', { name: 'Allow' }).click();
  await expect.poll(() => callback).toContain('code=');
  const tok = await (
    await request.post(asMeta.token_endpoint, {
      form: {
        grant_type: 'authorization_code',
        code: new URL(callback).searchParams.get('code')!,
        redirect_uri: redirect,
        client_id: reg.client_id,
        code_verifier: verifier,
      },
    })
  ).json();

  const client = new Client({ name: 'claude-ai', version: '1.0.0' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(resource.resource), {
      requestInit: { headers: { Authorization: `Bearer ${tok.access_token}` } },
    }),
  );
  const found = await client.callTool({
    name: 'search_patterns',
    arguments: { query: 'pricing page with yearly toggle' },
  });
  const slug = (found.structuredContent as { items: { slug: string }[] }).items[0]!.slug;
  const pattern = await client.callTool({
    name: 'get_pattern',
    arguments: { id: slug, tool: 'claude-code' },
  });
  expect(pattern.isError).toBeFalsy();
  expect((pattern.structuredContent as { prompt: string }).prompt).toContain('1press');
  const mine = await client.callTool({ name: 'get_my_system', arguments: { format: 'css' } });
  expect(mine.isError).toBeFalsy();
  expect((mine.structuredContent as { content: string }).content).toContain(':root');
  await client.close();
});

test('CLI pulls a system into a repo as tokens.css and a CLAUDE.md section', async ({
  baseURL,
}) => {
  execFileSync('npx', ['tsc', '-p', 'tsconfig.build.json'], { cwd: join(ROOT, 'packages/cli') });
  const dir = mkdtempSync(join(tmpdir(), '1press-gate-'));
  writeFileSync(join(dir, 'CLAUDE.md'), '# My app\n\nKeep this line.\n');
  const run = () =>
    execFileSync(
      'node',
      [join(ROOT, 'packages/cli/dist/cli.js'), 'pull', 'linear-inspired', '--dir', dir],
      {
        env: { ...process.env, ONEPRESS_API_URL: baseURL!, NO_COLOR: '1', FORCE_COLOR: '' },
      },
    ).toString();
  run();
  const css = readFileSync(join(dir, 'tokens.css'), 'utf8');
  expect(css).toContain(':root');
  expect(css).toContain('/s/linear-inspired');
  const md = readFileSync(join(dir, 'CLAUDE.md'), 'utf8');
  expect(md).toContain('Keep this line.');
  expect(md).toContain('<!-- 1press:start -->');
  expect(md).toContain('<!-- 1press:end -->');
  run();
  expect(readFileSync(join(dir, 'CLAUDE.md'), 'utf8').match(/1press:start/g)).toHaveLength(1);
  const pulls = execFileSync('psql', [
    'postgres://postgres@127.0.0.1:54322/onepress_mcp_e2e',
    '-Atc',
    "select count(*) from pulls where source = 'api' and client = 'cli'",
  ])
    .toString()
    .trim();
  expect(Number(pulls)).toBeGreaterThan(0);
});

test('Extension saves the current site to 1press', async () => {
  const ext = join(ROOT, 'apps/extension');
  execFileSync('node', ['scripts/build.mjs'], {
    cwd: ext,
    env: { ...process.env, ONEPRESS_BASE: WEB },
  });
  const dist = join(ext, 'dist');
  const hex = createHash('sha256').update(realpathSync(dist)).digest('hex').slice(0, 32);
  const id = [...hex].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
  });
  try {
    const page = await context.newPage();
    await page.goto(
      `chrome-extension://${id}/popup.html?url=${encodeURIComponent('https://stripe.com/pricing')}`,
    );
    const save = page.getByRole('link', { name: /Save to 1press/ });
    await expect(save).toBeVisible();
    const href = await save.getAttribute('href');
    expect(href).toBe(`${WEB}/submit?url=${encodeURIComponent('https://stripe.com/pricing')}`);
  } finally {
    await context.close();
  }
});
