/**
 * Phase 3 gate (section 34): a leaderboard publishes with all 20 briefs, labeled as a curator pilot
 * before launch, with numbers that reproduce from the raw CSV.
 *
 * No model keys are available to this build, so the gate seeds a clearly labeled fixture pilot
 * month (fixture renders, fixture model names, curator votes) into the local test database only,
 * then removes it. The real first leaderboard needs ANTHROPIC_API_KEY and the monthly runner
 * (docs/lanes/press.md, D-press-11).
 */
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { BRIEFS } from '../../packages/taste/src/benchmark/briefs';
import { leaderboard, parseVotesCsv } from '../../packages/taste/src/benchmark/stats';
import { closeDb, db, DB_URL } from '../press/helpers';

const MONTH = '2031-08';
const MODEL = 'Fixture model A';

async function cleanup() {
  const sql = db();
  await sql`delete from benchmark_votes where run_a in (select id from benchmark_runs where month = ${MONTH})`;
  await sql`delete from benchmark_runs where month = ${MONTH}`;
  await sql`delete from benchmark_months where month = ${MONTH}`;
}

test.beforeAll(async () => {
  if (!/127\.0\.0\.1|localhost/.test(DB_URL))
    throw new Error('phase 3 gate seeds fixtures: local database only');
  const sql = db();
  await cleanup();
  await sql`insert into benchmark_months (month, status, is_pilot, title, summary, body, published_at)
    values (${MONTH}, 'closed', true, ${'1press benchmark, fixture pilot'}, ${'Fixture pilot summary.'},
      ${'Fixture pilot body. Curator votes on fixture renders.'}, now())`;
  // One with/without pair per brief; curators prefer the 1press version on 3 of every 4 votes.
  let v = 0;
  for (const brief of BRIEFS) {
    const [w] = await sql<
      { id: string }[]
    >`insert into benchmark_runs (month, model, brief_slug, with_1press, image_url, provider)
      values (${MONTH}, ${MODEL}, ${brief.slug}, true, null, 'fixture') returning id`;
    const [o] = await sql<
      { id: string }[]
    >`insert into benchmark_runs (month, model, brief_slug, with_1press, image_url, provider)
      values (${MONTH}, ${MODEL}, ${brief.slug}, false, null, 'fixture') returning id`;
    for (let i = 0; i < 4; i++, v++) {
      const choice = i < 3 ? w!.id : o!.id;
      await sql`insert into benchmark_votes (visitor_hash, run_a, run_b, choice, is_pilot)
        values (${'gate3-curator-' + i}, ${w!.id}, ${o!.id}, ${choice}, true)`;
    }
  }
  expect(v).toBe(BRIEFS.length * 4);
});

test.afterAll(async () => {
  await cleanup();
  await closeDb();
});

test('phase 3: the first leaderboard covers 20 briefs, is labeled a pilot and reproduces from the CSV', async ({
  page,
  request,
}) => {
  expect(BRIEFS).toHaveLength(20);
  expect(new Set(BRIEFS.map((b) => b.slug)).size).toBe(20);

  await page.goto('/benchmark');
  await expect(page.getByRole('heading', { name: 'AI taste leaderboard', level: 1 })).toBeVisible();
  await expect(page.getByText('Curator pilot').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'The 20 briefs' })).toBeVisible();
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical')).toEqual(
    [],
  );

  await page.goto(`/benchmark/${MONTH}`);
  await expect(page.getByText('Curator pilot').first()).toBeVisible();
  await expect(page.getByText('75%').first()).toBeVisible();

  const res = await request.get(`/benchmark/${MONTH}/data.csv`);
  expect(res.status()).toBe(200);
  const { runs, votes } = parseVotesCsv(await res.text());
  expect(new Set(runs.map((r) => r.briefSlug)).size).toBe(20);
  const board = leaderboard(runs, votes);
  expect(board.totalVotes).toBe(80);
  expect(board.overall?.withWinRate).toBe(0.75);
});
