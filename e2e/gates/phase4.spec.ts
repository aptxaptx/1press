/**
 * Phase 4 gate (section 34): the Explorer at scale. 100 apps, about 5,000 screens and 300 flows,
 * under 10% capture failures, with crops, videos and history attached, and the staff tools that
 * watch it (/admin coverage and queue, /admin/gold).
 *
 * Reads the lane database the scale run filled (onepress_engine); it writes only throwaway staff
 * profiles, which it removes. Run: web on 3001 against that database, then
 * `cd e2e && npx playwright test -c engine/playwright.config.ts gates/phase4`.
 */
import { expect, test } from '@playwright/test';
import { explorerReport } from '../../apps/workers/src/scale/report';
import { SEED_APPS } from '../../apps/workers/src/seed/apps';
import {
  cleanupUsers,
  expectNoSeriousA11y,
  makeUser,
  signInAs,
  sql,
  type TestUser,
} from '../engine/helpers';

let admin: TestUser;

test.beforeAll(async () => {
  admin = await makeUser('gate4', 'admin');
});

test.afterAll(async () => {
  await cleanupUsers();
  await sql.end();
});

test('explorer report meets the phase 4 targets', async () => {
  const r = await explorerReport(sql);
  console.log('explorer report', JSON.stringify(r));
  expect(r.problems).toEqual([]);
  expect(r.apps).toBeGreaterThanOrEqual(100);
  expect(r.screens).toBeGreaterThanOrEqual(4500);
  expect(r.flows).toBeGreaterThanOrEqual(300);
  expect(r.failureRate).toBeLessThan(0.1);
  // Breadth: no single category is most of the library.
  expect(Object.keys(r.byCategory).length).toBeGreaterThanOrEqual(10);
  expect(Math.max(...Object.values(r.byCategory))).toBeLessThan(r.apps * 0.35);
});

test('the section 21 seed list is captured', async () => {
  const rows = await sql<{ slug: string }[]>`
    select distinct a.slug from apps a join screens s on s.app_id = a.id
    where s.superseded_at is null and s.status = 'published' and a.slug = any(${SEED_APPS.map((a) => a.slug)})`;
  const missing = SEED_APPS.map((a) => a.slug).filter((s) => !rows.some((r) => r.slug === s));
  console.log('seed apps without screens (login walls or robots):', missing);
  expect(rows.length).toBeGreaterThanOrEqual(20);
});

test('screens carry tags, scores, credit and the parts built on them', async () => {
  const [c] = await sql<
    {
      untyped: number;
      unscored: number;
      uncredited: number;
      crops: number;
      videos: number;
      badflows: number;
      flowtypes: number;
    }[]
  >`
    select
      (select count(*)::int from screens where superseded_at is null and screen_type is null) as untyped,
      (select count(*)::int from screens where superseded_at is null and taste_score is null) as unscored,
      (select count(*)::int from apps a where exists (select 1 from screens s where s.app_id = a.id)
         and (a.credit_name is null or a.credit_url is null)) as uncredited,
      (select count(*)::int from element_crops) as crops,
      (select count(*)::int from screen_videos) as videos,
      (select count(*)::int from flows f where cardinality(f.screen_ids) <> cardinality(f.step_notes)
         or exists (select 1 from unnest(f.screen_ids) sid
           where not exists (select 1 from screens s where s.id = sid))) as badflows,
      (select count(*)::int from flows f where not exists (
         select 1 from taxonomy t where t.kind = 'flow_type' and t.slug = f.flow_type)) as flowtypes`;
  expect(c).toMatchObject({ untyped: 0, unscored: 0, uncredited: 0, badflows: 0, flowtypes: 0 });
  expect(c!.crops).toBeGreaterThan(1000);
  expect(c!.videos).toBeGreaterThan(100);
});

test('an auto-captured screen page is public, labeled and credited', async ({ page }) => {
  const [s] = await sql<{ id: string; name: string }[]>`
    select s.id, a.name from screens s join apps a on a.id = s.app_id
    where s.source = 'explorer' and s.superseded_at is null and s.status = 'published'
      and s.viewport = 1440 and s.score_route <> 'reference'
    order by s.taste_score desc nulls last limit 1`;
  const res = await page.goto(`/screens/${s!.id}`);
  expect(res?.status()).toBe(200);
  await expect(page.getByText('Auto-captured').first()).toBeVisible();
  await expect(page.getByRole('link', { name: new RegExp(s!.name) }).first()).toBeVisible();
});

test('/admin shows queue and coverage from the scale run', async ({ context, page }) => {
  await signInAs(context, admin);
  await page.goto('/admin');
  const cov = page.getByRole('table', { name: 'Apps by category' });
  await expect(cov).toBeVisible();
  expect(await cov.locator('tbody tr').count()).toBeGreaterThanOrEqual(10);
  await expect(page.getByRole('heading', { level: 2, name: 'Queue' })).toBeVisible();
  await expectNoSeriousA11y(page);
  await page.goto('/admin/gold');
  await expect(page.getByRole('button', { name: 'Save and next' })).toBeVisible();
});
