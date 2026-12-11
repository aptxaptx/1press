import type { Sql } from '@1press/db';

/**
 * `pnpm explorer:report` (P4-12): the library against the phase 4 targets. Capture failure rate
 * = failed pages / (captured + failed) over the latest explore job per app; policy skips
 * (robots, off-site redirects, duplicates, 4xx) are not failures, and a dead job counts as one
 * failure per page it planned (D-engine-21).
 */
export const SCALE_TARGETS = { apps: 100, screens: 4500, flows: 300, maxFailureRate: 0.1 };

export interface ExplorerReport {
  apps: number;
  screens: number;
  flows: number;
  pages: { ok: number; skipped: number; failed: number };
  deadJobs: number;
  failureRate: number;
  costCents: number;
  byCategory: Record<string, number>;
  problems: string[];
}

export async function explorerReport(sql: Sql, targets = SCALE_TARGETS): Promise<ExplorerReport> {
  const [c] = await sql<{ apps: number; screens: number; flows: number }[]>`
    select
      (select count(distinct app_id)::int from public.screens where status = 'published' and superseded_at is null) as apps,
      (select count(*)::int from public.screens where status = 'published' and superseded_at is null) as screens,
      (select count(*)::int from public.flows where status = 'published' and cardinality(screen_ids) >= 2) as flows`;
  const jobs = await sql<
    {
      status: string;
      result: { pages?: { ok: number; skipped: number; failed: number } } | null;
      cost: number;
    }[]
  >`
    select distinct on (coalesce(app_id::text, payload->'app'->>'slug', id::text)) status, result, cost_cents as cost
    from public.explorer_jobs where kind = 'explore'
    order by coalesce(app_id::text, payload->'app'->>'slug', id::text), updated_at desc`;
  const pages = { ok: 0, skipped: 0, failed: 0 };
  let deadJobs = 0;
  let costCents = 0;
  for (const j of jobs) {
    costCents += j.cost;
    if (j.status === 'dead') {
      deadJobs++;
      pages.failed += 1;
      continue;
    }
    if (!j.result?.pages) continue;
    pages.ok += j.result.pages.ok;
    pages.skipped += j.result.pages.skipped;
    pages.failed += j.result.pages.failed;
  }
  const failureRate =
    pages.ok + pages.failed
      ? Math.round((pages.failed / (pages.ok + pages.failed)) * 1000) / 1000
      : 0;
  const cats = await sql<{ category: string; n: number }[]>`
    select coalesce(a.category, 'other') as category, count(distinct a.id)::int as n
    from public.apps a join public.screens s on s.app_id = a.id and s.superseded_at is null
    group by 1 order by 2 desc`;
  const problems: string[] = [];
  if (c!.apps < targets.apps) problems.push(`${c!.apps} apps (target ${targets.apps})`);
  if (c!.screens < targets.screens)
    problems.push(`${c!.screens} screens (target about ${targets.screens})`);
  if (c!.flows < targets.flows) problems.push(`${c!.flows} flows (target ${targets.flows})`);
  if (failureRate >= targets.maxFailureRate)
    problems.push(`capture failure rate ${failureRate} (target under ${targets.maxFailureRate})`);
  return {
    ...c!,
    pages,
    deadJobs,
    failureRate,
    costCents,
    byCategory: Object.fromEntries(cats.map((r) => [r.category, r.n])),
    problems,
  };
}
