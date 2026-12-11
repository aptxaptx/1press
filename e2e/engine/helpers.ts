import { createHmac } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, type BrowserContext, type Page } from '@playwright/test';
import { createDb } from '@1press/db';

export const DATABASE_URL =
  process.env.DATABASE_URL || 'postgres://postgres@127.0.0.1:54322/onepress_engine';
export const BASE_URL = process.env.BASE_URL || 'http://localhost:3001';
export const sql = createDb(DATABASE_URL, 2);

const EMAIL_DOMAIN = 'e2e-engine.1press.dev';

export interface TestUser {
  id: string;
  handle: string;
}

/** Create a profile with a role (the auth.users trigger makes the profile). */
export async function makeUser(
  prefix: string,
  role: 'member' | 'creator' | 'curator' | 'admin',
): Promise<TestUser> {
  const handle =
    `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`.slice(0, 30);
  const email = `${handle}@${EMAIL_DOMAIN}`;
  await sql`insert into auth.users (email) values (${email})`;
  const [row] = await sql<{ id: string }[]>`
    update profiles set handle = ${handle}, name = ${handle}, role = ${role}
    where id = (select id from auth.users where email = ${email}) returning id`;
  if (!row) throw new Error(`profile for ${email} was not created`);
  return { id: row.id, handle };
}

export async function cleanupUsers() {
  await sql`delete from auth.users where email like ${'%@' + EMAIL_DOMAIN}`;
}

/** Sign in through the lane dev session cookie (same signing as apps/web/lib/community/session.ts). */
export async function signInAs(context: BrowserContext, user: TestUser) {
  const secret = process.env.ONEPRESS_SESSION_SECRET || 'dev-only-community-lane-secret';
  const mac = createHmac('sha256', secret).update(user.id).digest('base64url');
  await context.addCookies([
    { name: 'op_lane_session', value: `${user.id}.${mac}`, url: BASE_URL },
  ]);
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
