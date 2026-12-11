/**
 * Benchmark journeys (P3-04, P3-05): blind voting never leaks labels before the vote, votes are
 * one per pair, and the leaderboard reproduces from the raw CSV. Seeds clearly labeled fixture
 * runs into the lane's test database only.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createDb, type Sql } from '@1press/db';
import { DB_URL } from './helpers';
import { BRIEFS } from '../../packages/taste/src/benchmark/briefs';
import { leaderboard, parseVotesCsv } from '../../packages/taste/src/benchmark/stats';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const STORAGE = process.env.STORAGE_DIR || path.join(ROOT, 'storage');
const MODELS = ['Fixture model A', 'Fixture model B'];
const VOTE_MONTH = '2031-05';
const CLOSED_MONTH = '2031-04';

let sql: Sql;

async function seedMonth(
  month: string,
  status: 'voting' | 'closed',
  browserShot: (html: string) => Promise<Buffer>,
) {
  await sql`delete from benchmark_votes where run_a in (select id from benchmark_runs where month = ${month})`;
  await sql`delete from benchmark_runs where month = ${month}`;
  await sql`delete from benchmark_months where month = ${month}`;
  await sql`insert into benchmark_months (month, status, is_pilot, title, summary, body, published_at)
    values (${month}, ${status}, false, ${'1press benchmark, fixture'}, ${'Fixture summary.'}, ${'Fixture body.'}, ${status === 'closed' ? new Date() : null})`;
  const ids: Record<string, string> = {};
  for (const brief of BRIEFS.slice(0, 2)) {
    for (const model of MODELS) {
      for (const w of [false, true]) {
        const rel = `benchmark/${month}/e2e-${brief.slug}-${MODELS.indexOf(model)}-${w ? 1 : 0}.png`;
        const file = path.join(STORAGE, rel);
        await mkdir(path.dirname(file), { recursive: true });
        await writeFile(
          file,
          await browserShot(
            `<body style="font:24px system-ui;padding:40px"><h1>${brief.title}</h1><p>Fixture screen</p></body>`,
          ),
        );
        const [r] = await sql<
          { id: string }[]
        >`insert into benchmark_runs (month, model, brief_slug, with_1press, image_url, provider)
          values (${month}, ${model}, ${brief.slug}, ${w}, ${'/press/media/' + rel}, 'fixture') returning id`;
        ids[`${brief.slug}|${model}|${w}`] = r!.id;
      }
    }
  }
  return ids;
}

test.describe('benchmark', () => {
  test.beforeAll(async ({ browser }) => {
    const url = DB_URL;
    if (!/127\.0\.0\.1|localhost/.test(url))
      throw new Error('benchmark e2e seeds fixture runs: local DATABASE_URL only');
    sql = createDb(url, 2);
    const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
    const shot = async (html: string) => {
      await page.setContent(html);
      return page.screenshot();
    };
    await seedMonth(VOTE_MONTH, 'voting', shot);
    const closed = await seedMonth(CLOSED_MONTH, 'closed', shot);
    const p = BRIEFS[0]!.slug;
    const a = closed[`${p}|${MODELS[0]}|true`]!;
    const b = closed[`${p}|${MODELS[0]}|false`]!;
    for (const [i, choice] of [a, a, b].entries()) {
      await sql`insert into benchmark_votes (visitor_hash, run_a, run_b, choice) values (${'e2e-' + i}, ${a}, ${b}, ${choice})`;
    }
    await page.close();
  });
  test.afterAll(async () => {
    for (const m of [VOTE_MONTH, CLOSED_MONTH]) {
      await sql`delete from benchmark_votes where run_a in (select id from benchmark_runs where month = ${m})`;
      await sql`delete from benchmark_runs where month = ${m}`;
      await sql`delete from benchmark_months where month = ${m}`;
    }
    await sql.end();
  });

  test('blind vote never exposes model labels before voting, then reveals them', async ({
    page,
  }) => {
    const bodies: string[] = [];
    page.on('response', async (res) => {
      const type = res.headers()['content-type'] ?? '';
      if (/json|html|javascript|text/.test(type)) bodies.push(await res.text().catch(() => ''));
    });
    await page.goto('/benchmark/vote');
    await expect(page.getByRole('heading', { name: 'Vote blind' })).toBeVisible();
    const left = page.getByRole('button', { name: /Left is better/ });
    await expect(left).toBeVisible();
    const html = await page.content();
    for (const m of MODELS) expect(html).not.toContain(m);
    expect(bodies.join('\n')).not.toMatch(/Fixture model|with_1press|"model"/);
    const runIds = await sql<
      { id: string }[]
    >`select id from benchmark_runs where month = ${VOTE_MONTH}`;
    for (const r of runIds) expect(html).not.toContain(r.id);
    await expect(page.locator('img').first()).toHaveJSProperty('complete', true);

    await page.waitForTimeout(1300);
    await left.click();
    await expect(page.getByText(/Vote saved/)).toBeVisible();
    await expect(page.getByText(/Fixture model (A|B) (with 1press|alone)/).first()).toBeVisible();
    const [{ n } = { n: -1 }] = await sql<
      { n: number }[]
    >`select count(*)::int as n from benchmark_votes v join benchmark_runs r on r.id = v.run_a where r.month = ${VOTE_MONTH}`;
    expect(n).toBe(1);
    await page.getByRole('button', { name: 'Next pair' }).click();
    await expect(page.getByRole('button', { name: /Left is better/ })).toBeEnabled();
  });

  test('a vote is counted once per pair even if replayed', async ({ page, request }) => {
    await page.goto('/benchmark/vote');
    const src = await page.locator('img').first().getAttribute('src');
    const token = src!.split('/')[4]!;
    await page.waitForTimeout(1300);
    const first = await page.request.post('/api/benchmark/vote', { data: { token, pick: 'left' } });
    expect(first.ok()).toBe(true);
    expect((await first.json()).counted).toBe(true);
    const again = await page.request.post('/api/benchmark/vote', {
      data: { token, pick: 'right' },
    });
    expect((await again.json()).counted).toBe(false);
    const forged = await request.post('/api/benchmark/vote', {
      data: { token: token.slice(0, -4) + 'AAAA', pick: 'left' },
    });
    expect(forged.status()).toBe(410);
  });

  test('leaderboard numbers reproduce from the raw CSV', async ({ page, request }) => {
    await page.goto(`/benchmark/${CLOSED_MONTH}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText('67%').first()).toBeVisible();
    const csv = await (await request.get(`/benchmark/${CLOSED_MONTH}/data.csv`)).text();
    const { runs, votes } = parseVotesCsv(csv);
    const lb = leaderboard(runs, votes);
    expect(lb.totalVotes).toBe(3);
    expect(Math.round(lb.overall!.withWinRate * 100)).toBe(67);
    const ld = await page.locator('script[type="application/ld+json"]').first().textContent();
    expect(JSON.parse(ld!)['@type']).toBe('Article');
    expect((await request.get(`/benchmark/${VOTE_MONTH}/data.csv`)).status()).toBe(404);
  });

  test('benchmark pages have no serious accessibility issues', async ({ page }) => {
    for (const url of ['/benchmark', '/benchmark/vote', `/benchmark/${CLOSED_MONTH}`]) {
      await page.goto(url);
      const r = await new AxeBuilder({ page }).analyze();
      const serious = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(serious.map((v) => `${url}: ${v.id}`)).toEqual([]);
    }
  });
});
