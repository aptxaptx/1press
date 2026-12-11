/**
 * Benchmark scheduler and CLI (P3-06).
 *
 *   tsx apps/workers/src/benchmark/cli.ts tick            # hourly cron (BENCHMARK_CRON); idempotent
 *   tsx apps/workers/src/benchmark/cli.ts run [--month YYYY-MM] [--limit N]
 *   tsx apps/workers/src/benchmark/cli.ts close --month YYYY-MM
 *
 * tick asks schedule.nextAction what to do: start or resume this month's run, open voting when
 * every run exists, or close last month and publish its report. Safe to call any number of times.
 */
import { fileURLToPath } from 'node:url';
import { db, type Sql } from '@1press/db';
import { BRIEFS } from '@1press/taste/benchmark/briefs';
import { buildReport } from '@1press/taste/benchmark/report';
import {
  monthKey,
  nextAction,
  type MonthStatus,
  type ScheduleAction,
} from '@1press/taste/benchmark/schedule';
import { leaderboard } from '@1press/taste/benchmark/stats';
import { dbContext } from './context';
import { enabledProviders } from './providers';
import { closeRenderer, renderHtml } from './render';
import { monthComplete, runMonth, type Provider, type Renderer } from './runner';

export interface TickDeps {
  sql: Sql;
  now?: Date;
  providers?: Provider[];
  render?: Renderer;
  log?: (msg: string) => void;
}

export async function closeMonth(
  sql: Sql,
  month: string,
): Promise<{ title: string; summary: string }> {
  const [m] = await sql<
    { is_pilot: boolean }[]
  >`select is_pilot from benchmark_months where month = ${month}`;
  const isPilot = m?.is_pilot ?? true;
  const runs = await sql<{ id: string; model: string; with_1press: boolean; brief_slug: string }[]>`
    select id, model, with_1press, brief_slug from benchmark_runs where month = ${month} and status = 'done'`;
  const votes = await sql<{ run_a: string; run_b: string; choice: string }[]>`
    select run_a, run_b, choice from benchmark_votes v
    where exists (select 1 from benchmark_runs r where r.id = v.run_a and r.month = ${month})
      and v.is_pilot = ${isPilot}`;
  const lb = leaderboard(
    runs.map((r) => ({
      id: r.id,
      model: r.model,
      with1press: r.with_1press,
      briefSlug: r.brief_slug,
    })),
    votes.map((v) => ({ runA: v.run_a, runB: v.run_b, choice: v.choice })),
  );
  const briefs = new Set(runs.map((r) => r.brief_slug)).size;
  const report = buildReport(month, lb, { isPilot, briefs });
  await sql`
    update benchmark_months set status = 'closed', title = ${report.title}, summary = ${report.summary},
      body = ${report.body}, published_at = coalesce(published_at, now())
    where month = ${month}`;
  return report;
}

export async function tick(deps: TickDeps): Promise<ScheduleAction> {
  const { sql } = deps;
  const now = deps.now ?? new Date();
  const log = deps.log ?? console.log;
  const providers = deps.providers ?? enabledProviders();
  const rows = await sql<
    { month: string; status: MonthStatus }[]
  >`select month, status from benchmark_months`;
  const months = Object.fromEntries(rows.map((r) => [r.month, r.status]));
  const current = monthKey(now);
  const complete = await monthComplete(
    sql,
    current,
    providers.map((p) => p.model),
  );
  const action = nextAction(now, months, complete);
  if (action.kind === 'start-run') {
    if (!providers.length) {
      await sql`insert into benchmark_months (month, status) values (${action.month}, 'scheduled') on conflict (month) do nothing`;
      log(
        `benchmark ${action.month}: no model keys configured; nothing to run (see docs/SETUP.md)`,
      );
      return action;
    }
    await sql`
      insert into benchmark_months (month, status, is_pilot) values (${action.month}, 'running', ${process.env.BENCHMARK_PUBLIC !== '1'})
      on conflict (month) do update set status = 'running' where benchmark_months.status = 'scheduled'`;
    const summary = await runMonth({
      sql,
      month: action.month,
      providers,
      render: deps.render ?? renderHtml,
      context: dbContext(sql),
      log,
    });
    log(`benchmark ${action.month}: ${JSON.stringify(summary)}`);
    if (
      await monthComplete(
        sql,
        action.month,
        providers.map((p) => p.model),
      )
    ) {
      await sql`update benchmark_months set status = 'voting' where month = ${action.month} and status = 'running'`;
    }
  } else if (action.kind === 'open-voting') {
    await sql`update benchmark_months set status = 'voting' where month = ${action.month} and status = 'running'`;
    log(`benchmark ${action.month}: voting open`);
  } else if (action.kind === 'close-and-report') {
    const r = await closeMonth(sql, action.month);
    log(`benchmark ${action.month}: closed. ${r.summary}`);
  }
  return action;
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const sql = db();
  const cmd = process.argv[2] ?? 'tick';
  try {
    if (cmd === 'tick') await tick({ sql });
    else if (cmd === 'run') {
      const month = arg('month') ?? monthKey(new Date());
      const limit = arg('limit') ? Number(arg('limit')) : undefined;
      const providers = enabledProviders();
      if (!providers.length)
        throw new Error(
          'No benchmark providers enabled: set ANTHROPIC_API_KEY (and BENCHMARK_PROVIDERS for others).',
        );
      await sql`insert into benchmark_months (month, status) values (${month}, 'running') on conflict (month) do nothing`;
      console.log(
        await runMonth({
          sql,
          month,
          providers,
          render: renderHtml,
          context: dbContext(sql),
          limit,
          briefs: BRIEFS,
          log: console.log,
        }),
      );
    } else if (cmd === 'close') {
      const month = arg('month');
      if (!month) throw new Error('--month YYYY-MM is required');
      console.log(await closeMonth(sql, month));
    } else throw new Error(`unknown command ${cmd}`);
  } finally {
    await closeRenderer();
    await sql.end();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
