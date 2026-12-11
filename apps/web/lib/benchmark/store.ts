/** Benchmark data access for the web app (owner role; visibility enforced here). */
import { db } from '@1press/db';
import { leaderboard, votesCsv, type Leaderboard } from '@1press/taste/benchmark/stats';
import { startOfUtcDay } from '@1press/taste/press/limits';

export interface MonthRow {
  month: string;
  status: 'scheduled' | 'running' | 'voting' | 'closed';
  is_pilot: boolean;
  title: string | null;
  summary: string | null;
  body: string | null;
  published_at: Date | null;
}

export const VOTE_LIMITS = { perVoterPerDay: 300, perIpPerDay: 600, minMsOnPair: 1200 } as const;

export async function listMonths(): Promise<MonthRow[]> {
  return db()<MonthRow[]>`
    select month, status, is_pilot, title, summary, body, published_at from benchmark_months
    where status in ('voting', 'closed') order by month desc`;
}

export async function getMonth(month: string): Promise<MonthRow | null> {
  const [row] = await db()<MonthRow[]>`
    select month, status, is_pilot, title, summary, body, published_at from benchmark_months where month = ${month}`;
  return row ?? null;
}

export async function votingMonth(): Promise<MonthRow | null> {
  const [row] = await db()<MonthRow[]>`
    select month, status, is_pilot, title, summary, body, published_at from benchmark_months
    where status = 'voting' order by month desc limit 1`;
  return row ?? null;
}

interface RunRow {
  id: string;
  model: string;
  with_1press: boolean;
  brief_slug: string;
}

async function monthData(month: string, pilot: boolean) {
  const runs = await db()<RunRow[]>`
    select id, model, with_1press, brief_slug from benchmark_runs where month = ${month} and status = 'done'`;
  const votes = await db()<{ run_a: string; run_b: string; choice: string; created_at: Date }[]>`
    select v.run_a, v.run_b, v.choice, v.created_at from benchmark_votes v
    join benchmark_runs r on r.id = v.run_a
    where r.month = ${month} and v.is_pilot = ${pilot} order by v.created_at`;
  return {
    runs: runs.map((r) => ({
      id: r.id,
      model: r.model,
      with1press: r.with_1press,
      briefSlug: r.brief_slug,
    })),
    votes: votes.map((v) => ({
      runA: v.run_a,
      runB: v.run_b,
      choice: v.choice,
      createdAt: v.created_at.toISOString(),
    })),
  };
}

/** Leaderboard for a closed month (model identities are public only once a month closes). */
export async function monthLeaderboard(m: MonthRow): Promise<Leaderboard | null> {
  if (m.status !== 'closed') return null;
  const { runs, votes } = await monthData(m.month, m.is_pilot);
  return leaderboard(runs, votes);
}

export async function monthCsv(m: MonthRow): Promise<string | null> {
  if (m.status !== 'closed') return null;
  const { runs, votes } = await monthData(m.month, m.is_pilot);
  return votesCsv(runs, votes);
}

export async function votesSoFar(month: string): Promise<number> {
  const [r] = await db()<{ n: number }[]>`
    select count(*)::int as n from benchmark_votes v join benchmark_runs r on r.id = v.run_a where r.month = ${month}`;
  return r?.n ?? 0;
}

/**
 * A random pair of runs of the same brief the voter has not judged yet. Half the time it is a
 * head-to-head of one model with and without 1press, which is what the lift metric needs.
 */
export async function pickPair(
  month: string,
  voterKeys: string[],
): Promise<{ a: string; b: string; brief: string } | null> {
  const keys = voterKeys.length ? voterKeys : ['-'];
  const headToHead = Math.random() < 0.5;
  for (const preferH2h of headToHead ? [true, false] : [false, true]) {
    const [row] = await db()<{ a: string; b: string; brief: string }[]>`
      select a.id as a, b.id as b, a.brief_slug as brief
      from benchmark_runs a join benchmark_runs b
        on b.month = a.month and b.brief_slug = a.brief_slug and a.id < b.id and b.status = 'done'
      where a.month = ${month} and a.status = 'done'
        and (${!preferH2h} or (a.model = b.model and a.with_1press <> b.with_1press))
        and not exists (
          select 1 from benchmark_votes v
          where least(v.run_a, v.run_b) = a.id and greatest(v.run_a, v.run_b) = b.id and v.voter_key = any(${keys})
        )
      order by random() limit 1`;
    if (row) return row;
  }
  return null;
}

export async function runImage(runId: string, month: string): Promise<string | null> {
  const [r] = await db()<{ image_url: string | null }[]>`
    select image_url from benchmark_runs where id = ${runId} and month = ${month} and status = 'done'`;
  return r?.image_url ?? null;
}

export async function runBrief(runId: string): Promise<string | null> {
  const [r] = await db()<
    { brief_slug: string }[]
  >`select brief_slug from benchmark_runs where id = ${runId}`;
  return r?.brief_slug ?? null;
}

export async function revealLabels(ids: string[]): Promise<Record<string, string>> {
  const rows = await db()<
    RunRow[]
  >`select id, model, with_1press, brief_slug from benchmark_runs where id = any(${ids})`;
  return Object.fromEntries(
    rows.map((r) => [r.id, r.with_1press ? `${r.model} with 1press` : `${r.model} alone`]),
  );
}

export async function votesToday(
  voterKey: string,
  ipHash: string,
): Promise<{ voter: number; ip: number }> {
  const since = startOfUtcDay();
  const [r] = await db()<{ voter: number; ip: number }[]>`
    select count(*) filter (where voter_key = ${voterKey})::int as voter,
           count(*) filter (where ip_hash = ${ipHash})::int as ip
    from benchmark_votes where created_at >= ${since}`;
  return { voter: r?.voter ?? 0, ip: r?.ip ?? 0 };
}

export async function insertVote(v: {
  voterId: string | null;
  visitorHash: string | null;
  ipHash: string;
  runA: string;
  runB: string;
  choice: string;
  isPilot: boolean;
}): Promise<boolean> {
  const rows = await db()`
    insert into benchmark_votes (voter_id, visitor_hash, ip_hash, run_a, run_b, choice, is_pilot)
    values (${v.voterId}, ${v.voterId ? null : v.visitorHash}, ${v.ipHash}, ${v.runA}, ${v.runB}, ${v.choice}, ${v.isPilot})
    on conflict do nothing returning id`;
  return rows.length > 0;
}
