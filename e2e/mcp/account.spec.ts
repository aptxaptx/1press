import { test, expect } from '@playwright/test';
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const SAM = '4b1098a3-e3ae-589d-9d46-49e126204398';
const WEB = `http://127.0.0.1:${process.env.MCP_E2E_WEB_PORT || 3002}`;
const DB = 'postgres://postgres@127.0.0.1:54322/onepress_mcp_e2e';
const psql = (sql: string) => execFileSync('psql', [DB, '-Atc', sql]).toString().trim();

async function mcp(baseURL: string, token: string) {
  const client = new Client({ name: 'claude-code', version: '2.0.0' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${baseURL}/account/mcp`), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    }),
  );
  return client;
}

const slugOf = (r: { structuredContent?: unknown }) =>
  (r.structuredContent as { slug: string }).slug;

test('workspace choice reaches get_my_system through an API key', async ({ page, baseURL }) => {
  const prefix = randomBytes(4).toString('hex');
  const secret = randomBytes(24).toString('base64url');
  const hash = createHash('sha256').update(`e2e-pepper:${secret}`).digest('hex');
  psql(
    `insert into api_keys (user_id, name, prefix, secret_hash) values ('${SAM}', 'e2e', '${prefix}', '${hash}')`,
  );
  const key = `1p_${prefix}_${secret}`;

  const client = await mcp(baseURL!, key);
  // Pulling a system puts it on the member's workspace list.
  await client.callTool({ name: 'get_system', arguments: { id: 'stripe-inspired' } });
  await expect
    .poll(() =>
      psql(`select count(*) from pulls where user_id = '${SAM}' and item_type = 'system'`),
    )
    .not.toBe('0');

  await page.context().addCookies([{ name: 'op_dev_uid', value: SAM, url: WEB }]);
  await page.goto(`${WEB}/me/workspace`);
  await expect(page.getByRole('heading', { name: 'Workspace', level: 1 })).toBeVisible();
  const row = page.getByRole('listitem').filter({ hasText: 'Stripe-inspired' });
  await row.getByRole('button', { name: 'Make active' }).click();
  await expect(page.getByRole('status')).toHaveText('Active system updated.');
  await expect(row.getByText('Active')).toBeVisible();

  const mine = await client.callTool({ name: 'get_my_system', arguments: { format: 'claude-md' } });
  expect(mine.isError).toBeFalsy();
  expect(slugOf(mine)).toBe('stripe-inspired');
  await client.close();
});

test('OAuth: register, consent on the web, PKCE token, authed MCP call', async ({
  page,
  baseURL,
  request,
}) => {
  const redirect = 'http://localhost:6274/oauth/callback';
  const reg = await (
    await request.post(`${baseURL}/oauth/register`, {
      data: {
        redirect_uris: [redirect],
        client_name: 'Claude Code',
        token_endpoint_auth_method: 'none',
      },
    })
  ).json();
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const auth = new URL(`${baseURL}/oauth/authorize`);
  for (const [k, v] of Object.entries({
    response_type: 'code',
    client_id: reg.client_id,
    redirect_uri: redirect,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state: 'e2e-state',
    scope: 'read',
    resource: `${baseURL}/account/mcp`,
  }))
    auth.searchParams.set(k, v);

  // Capture the final redirect back to the client instead of loading it.
  let callback = '';
  page.on('request', (r) => {
    if (r.url().startsWith(redirect)) callback = r.url();
  });
  await page.route(`${redirect}**`, (route) => route.fulfill({ status: 200, body: 'ok' }));
  await page.context().addCookies([{ name: 'op_dev_uid', value: SAM, url: WEB }]);
  await page.goto(auth.toString());
  await expect(
    page.getByRole('heading', { name: 'Allow Claude Code to use 1press?' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Allow' }).click();
  await expect.poll(() => callback).toContain('code=');
  const q = new URL(callback).searchParams;
  expect(q.get('state')).toBe('e2e-state');

  const tok = await (
    await request.post(`${baseURL}/oauth/token`, {
      form: {
        grant_type: 'authorization_code',
        code: q.get('code')!,
        redirect_uri: redirect,
        client_id: reg.client_id,
        code_verifier: verifier,
      },
    })
  ).json();
  expect(tok.token_type).toBe('Bearer');

  const client = await mcp(baseURL!, tok.access_token);
  const found = await client.callTool({ name: 'search_patterns', arguments: { query: 'pricing' } });
  expect(found.isError).toBeFalsy();
  const mine = await client.callTool({ name: 'get_my_system', arguments: {} });
  expect(mine.isError).toBeFalsy();
  await client.close();
});
