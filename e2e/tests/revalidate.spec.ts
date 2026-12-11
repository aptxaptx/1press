import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { signRevalidate } from '../../packages/db/src/revalidate';

/**
 * P5-09 on a production build (dev mode never caches): a cached app page shows a change only
 * after the signed revalidate call. Run with PROD_URL and REVALIDATE_SECRET matching the server.
 */
const PROD = process.env.PROD_URL ?? 'http://localhost:3100';
const SECRET = process.env.REVALIDATE_SECRET ?? 'e2e-revalidate-secret';
const DB = process.env.E2E_DATABASE_URL ?? 'postgres://postgres@127.0.0.1:54322/onepress';
const psql = (sql: string) => execFileSync('psql', [DB, '-Atc', sql]).toString().trim();

async function post(
  request: import('@playwright/test').APIRequestContext,
  body: object,
  secret = SECRET,
) {
  const text = JSON.stringify(body);
  const ts = Math.floor(Date.now() / 1000);
  return request.post(`${PROD}/api/revalidate`, {
    headers: {
      'content-type': 'application/json',
      'x-1press-timestamp': String(ts),
      'x-1press-signature': signRevalidate(secret, text, ts),
    },
    data: text,
  });
}

test('a publish shows up after the signed revalidate call, within a minute', async ({
  request,
}) => {
  const up = await request.get(`${PROD}/robots.txt`).catch(() => null);
  test.skip(!up?.ok(), `no production build at ${PROD}`);
  const before = psql(`select coalesce(description, '') from apps where slug = 'stripe'`);
  const marker = `Revalidation check ${Date.now()}`;
  try {
    await request.get(`${PROD}/a/stripe`); // warm the cache
    psql(`update apps set description = '${marker}' where slug = 'stripe'`);
    expect(await (await request.get(`${PROD}/a/stripe`)).text()).not.toContain(marker);

    expect((await post(request, { apps: ['stripe'] }, 'wrong-secret')).status()).toBe(401);
    const res = await post(request, { apps: ['stripe'] });
    expect(res.status()).toBe(200);
    expect((await res.json()).revalidated).toContain('/a/stripe');

    await expect
      .poll(async () => (await (await request.get(`${PROD}/a/stripe`)).text()).includes(marker), {
        timeout: 60_000,
      })
      .toBe(true);
  } finally {
    psql(
      `update apps set description = ${before ? `'${before.replace(/'/g, "''")}'` : 'null'} where slug = 'stripe'`,
    );
    await post(request, { apps: ['stripe'] });
  }
});
