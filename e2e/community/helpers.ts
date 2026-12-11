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
  baseURL = process.env.BASE_URL || 'http://localhost:3005',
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

/** Create a member with a given sign-in email (claims by email on the domain). Returns the handle. */
export async function memberWithEmail(prefix: string, email: string): Promise<string> {
  const handle =
    `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`.slice(0, 30);
  await sql`insert into auth.users (email) values (${email})`;
  await sql`update profiles set handle = ${handle} where id = (select id from auth.users where email = ${email})`;
  return handle;
}

/** A small PNG screenshot with a known palette (lavender canvas, white panel, navy, violet). */
export { settingsPng } from '../../packages/community/test/png';

/** The id of a seed or e2e profile by handle. */
export async function profileId(handle: string): Promise<string> {
  const [row] = await sql<{ id: string }[]>`select id from profiles where handle = ${handle}`;
  if (!row) throw new Error(`no profile ${handle}`);
  return row.id;
}

/** Mira's seeded public collection ("Calm product screens", seedWeekly). */
export async function seedCollectionId(): Promise<string> {
  const [row] = await sql<{ id: string }[]>`
    select c.id from collections c join profiles p on p.id = c.owner_id
    where p.handle = 'mira' and c.title = 'Calm product screens'`;
  if (!row) throw new Error('run the community seed first (seedWeekly)');
  return row.id;
}

/**
 * Publish `n` fixture patterns credited to a fresh e2e creator, one minute apart (newest last).
 * Removed with the creator by cleanupMembers (patterns.creator_id is set null; screens stay hidden).
 */
export async function creatorWithPatterns(
  n: number,
): Promise<{ handle: string; id: string; slugs: string[] }> {
  const handle = await freshMember('e2e_cre');
  const id = await profileId(handle);
  await sql`update profiles set role = 'creator' where id = ${id}`;
  const [app] = await sql<{ id: string }[]>`select id from apps where slug = 'community-fixtures'`;
  const slugs: string[] = [];
  for (let i = 0; i < n; i++) {
    const slug = `${handle.replace(/_/g, '-')}-p${i}`;
    const [scr] = await sql<{ id: string }[]>`
      insert into screens (app_id, image_url, width, height, title, source, status)
      values (${app!.id}, '/x.webp', 800, 500, ${`E2E screen ${i}`}, 'fixture', 'published') returning id`;
    await sql`insert into patterns (slug, screen_id, creator_id, title, prompt, status, created_at)
      values (${slug}, ${scr!.id}, ${id}, ${`E2E pattern ${i}`}, 'x', 'published', now() - make_interval(mins => ${n - i}))`;
    slugs.push(slug);
  }
  return { handle, id, slugs };
}

/** Remove patterns and screens made by creatorWithPatterns. */
export async function cleanupE2ePatterns() {
  await sql`delete from screens where source = 'fixture' and title like 'E2E screen %'`;
}

/**
 * Members private to the studio, claims and notifications specs. Their emails sit outside
 * cleanupMembers()'s pattern, so other specs running at the same time cannot delete them mid-test.
 */
export async function ownMember(prefix = 'e2e'): Promise<string> {
  const local = `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  return memberWithEmail(prefix, `${local}@studio-lane.e2e.test`);
}

export async function cleanupOwnMembers() {
  await sql`delete from auth.users where email like '%@studio-lane.e2e.test'`;
}
