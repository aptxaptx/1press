import { createHmac } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, type BrowserContext, type Page } from '@playwright/test';
import { createDb } from '@1press/db';

export const DATABASE_URL =
  process.env.DATABASE_URL || 'postgres://postgres@127.0.0.1:54335/onepress';
export const sql = createDb(DATABASE_URL, 2);

/** Sign in through the lane's dev session cookie (same signing as apps/web/lib/community/session.ts). */
export async function signInAs(
  context: BrowserContext,
  handle: string,
  baseURL = 'http://localhost:3005',
) {
  const [row] = await sql<{ id: string }[]>`select id from profiles where handle = ${handle}`;
  if (!row) throw new Error(`no seed profile ${handle}`);
  const secret = process.env.ONEPRESS_SESSION_SECRET || 'dev-only-community-lane-secret';
  const mac = createHmac('sha256', secret).update(row.id).digest('base64url');
  await context.addCookies([{ name: 'op_lane_session', value: `${row.id}.${mac}`, url: baseURL }]);
  return row.id;
}

export async function expectNoSeriousA11y(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(
    serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

/** Remove every account the e2e run created. Call from test.afterAll in specs that use freshMember. */
export async function cleanupMembers() {
  await sql`delete from auth.users where email like '%@e2e.1press.dev'`;
}

/** Create a fresh member for one test run and return its handle. */
export async function freshMember(prefix = 'e2e'): Promise<string> {
  const handle =
    `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`.slice(0, 30);
  await sql`insert into auth.users (email) values (${handle + '@e2e.1press.dev'})`;
  await sql`update profiles set handle = ${handle} where id = (select id from auth.users where email = ${handle + '@e2e.1press.dev'})`;
  return handle;
}
