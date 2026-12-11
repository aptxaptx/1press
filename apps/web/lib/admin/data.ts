import type { Sql } from '@1press/db';

/**
 * Admin dashboard reads (P4-10). Every function takes the viewer-scoped `sql` from `asViewer`, so
 * row-level security decides what comes back: explorer_jobs, pulls, takedowns, budget alerts and
 * AI usage are admin-only, tagging evals and gold labels are curator-only. Counts are cast to int
 * in SQL so the page never handles bigint.
 */

export const JOB_STATUSES = ['queued', 'running', 'done', 'failed', 'dead'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export interface Count {
  key: string;
  n: number;
}

export interface MetricsData {
  pullsBySource: Count[];
  pullsThisWeek: number;
  pullsLastWeek: number;
  creatorPulls: { handle: string | null; name: string; n: number }[];
  creatorsPulled: number;
  creatorPullsTotal: number;
  benchmark: { votes: number; wins: number; pilotVotes: number; pilotWins: number };
  retention: { cohort: number; retained: number };
}

export async function metrics(sql: Sql): Promise<MetricsData> {
  const pullsBySource = await sql<Count[]>`
    select source as key, count(*)::int as n from pulls
    where created_at > now() - interval '7 days' group by source order by n desc`;
  const [weeks] = await sql<{ this_week: number; last_week: number }[]>`
    select count(*) filter (where created_at > now() - interval '7 days')::int as this_week,
           count(*) filter (where created_at <= now() - interval '7 days')::int as last_week
    from pulls where created_at > now() - interval '14 days'`;
  const creatorPulls = await sql<{ handle: string | null; name: string; n: number }[]>`
    select p.handle, coalesce(p.name, p.handle, 'Unnamed') as name, count(*)::int as n
    from pulls u join profiles p on p.id = u.creator_id
    where u.created_at > now() - interval '7 days'
    group by p.id, p.handle, p.name order by n desc limit 10`;
  const [creatorTotals] = await sql<{ creators: number; total: number }[]>`
    select count(distinct creator_id)::int as creators, count(*)::int as total from pulls
    where creator_id is not null and created_at > now() - interval '7 days'`;
  // Head-to-head votes only: the same model with and without 1press (section 26 benchmark).
  const [bench] = await sql<
    { votes: number; wins: number; pilot_votes: number; pilot_wins: number }[]
  >`
    select count(*) filter (where not v.is_pilot)::int as votes,
           count(*) filter (where not v.is_pilot and w.with_1press)::int as wins,
           count(*) filter (where v.is_pilot)::int as pilot_votes,
           count(*) filter (where v.is_pilot and w.with_1press)::int as pilot_wins
    from benchmark_votes v
    join benchmark_runs a on a.id = v.run_a
    join benchmark_runs b on b.id = v.run_b
    join benchmark_runs w on w.id = v.choice
    where a.model = b.model and a.with_1press <> b.with_1press`;
  // Week-4 retention from the pulls table: of everyone whose first pull is at least four weeks
  // old, the share who pulled again during their fourth week.
  const [ret] = await sql<{ cohort: number; retained: number }[]>`
    with firsts as (
      select coalesce(user_id::text, visitor_hash) as k, min(created_at) as f from pulls
      where coalesce(user_id::text, visitor_hash) is not null group by 1
    )
    select count(*)::int as cohort,
           count(*) filter (where exists (
             select 1 from pulls p where coalesce(p.user_id::text, p.visitor_hash) = c.k
               and p.created_at >= c.f + interval '21 days' and p.created_at < c.f + interval '28 days'
           ))::int as retained
    from firsts c where c.f < now() - interval '28 days'`;
  return {
    pullsBySource,
    pullsThisWeek: weeks?.this_week ?? 0,
    pullsLastWeek: weeks?.last_week ?? 0,
    creatorPulls,
    creatorsPulled: creatorTotals?.creators ?? 0,
    creatorPullsTotal: creatorTotals?.total ?? 0,
    benchmark: {
      votes: bench?.votes ?? 0,
      wins: bench?.wins ?? 0,
      pilotVotes: bench?.pilot_votes ?? 0,
      pilotWins: bench?.pilot_wins ?? 0,
    },
    retention: { cohort: ret?.cohort ?? 0, retained: ret?.retained ?? 0 },
  };
}

export interface QueueRow {
  kind: string;
  counts: Record<JobStatus, number>;
  total: number;
}

export interface FailedJob {
  id: string;
  kind: string;
  status: JobStatus;
  app: string | null;
  attempts: number;
  max_attempts: number;
  error: string | null;
  updated_at: Date;
}

export interface QueueData {
  byKind: QueueRow[];
  totals: Record<JobStatus, number>;
  failed: FailedJob[];
  oldestQueuedMinutes: number | null;
  /** Pages skipped by policy in the latest explore job per app, by reason (D-engine-24). */
  skipReasons: Count[];
}

export async function queue(sql: Sql): Promise<QueueData> {
  const rows = await sql<{ kind: string; status: JobStatus; n: number }[]>`
    select kind, status, count(*)::int as n from explorer_jobs group by kind, status order by kind`;
  const empty = (): Record<JobStatus, number> => ({
    queued: 0,
    running: 0,
    done: 0,
    failed: 0,
    dead: 0,
  });
  const map = new Map<string, QueueRow>();
  const totals = empty();
  for (const r of rows) {
    const row = map.get(r.kind) ?? { kind: r.kind, counts: empty(), total: 0 };
    row.counts[r.status] = r.n;
    row.total += r.n;
    totals[r.status] += r.n;
    map.set(r.kind, row);
  }
  const failed = await sql<FailedJob[]>`
    select j.id, j.kind, j.status, a.name as app, j.attempts, j.max_attempts,
           left(j.error, 160) as error, j.updated_at
    from explorer_jobs j left join apps a on a.id = j.app_id
    where j.status in ('failed', 'dead') order by j.updated_at desc limit 20`;
  const [oldest] = await sql<{ minutes: number | null }[]>`
    select (extract(epoch from now() - min(run_after)) / 60)::int as minutes from explorer_jobs
    where status = 'queued' and run_after <= now()`;
  const skipReasons = await sql<Count[]>`
    select r.key, sum(r.value::int)::int as n
    from (
      select distinct on (coalesce(app_id::text, payload->'app'->>'slug')) result
      from explorer_jobs where kind = 'explore' and status = 'done'
      order by coalesce(app_id::text, payload->'app'->>'slug'), updated_at desc
    ) j, jsonb_each_text(coalesce(j.result->'pages'->'skipReasons', '{}'::jsonb)) r
    group by r.key order by n desc`;
  return {
    byKind: [...map.values()],
    totals,
    failed,
    oldestQueuedMinutes: oldest?.minutes ?? null,
    skipReasons,
  };
}

export interface CoverageData {
  apps: number;
  appsByCategory: Count[];
  appsByPlatform: Count[];
  screens: number;
  screensByPlatform: Count[];
  screensByType: Count[];
  screensByRoute: Count[];
  flows: number;
  candidatesByStatus: Count[];
}

export async function coverage(sql: Sql): Promise<CoverageData> {
  const [apps] = await sql<{ n: number }[]>`
    select count(*)::int as n from apps where status = 'published'`;
  const appsByCategory = await sql<Count[]>`
    select coalesce(category, 'uncategorized') as key, count(*)::int as n from apps
    where status = 'published' group by 1 order by n desc, key`;
  const appsByPlatform = await sql<Count[]>`
    select p as key, count(*)::int as n from apps, unnest(platforms) as p
    where status = 'published' group by 1 order by n desc, key`;
  const current = sql`s.superseded_at is null and s.status = 'published'`;
  const [screens] = await sql<{ n: number }[]>`
    select count(*)::int as n from screens s where ${current}`;
  const screensByPlatform = await sql<Count[]>`
    select s.platform as key, count(*)::int as n from screens s where ${current}
    group by 1 order by n desc`;
  const screensByType = await sql<Count[]>`
    select coalesce(s.screen_type, 'untagged') as key, count(*)::int as n from screens s
    where ${current} group by 1 order by n desc, key limit 15`;
  const screensByRoute = await sql<Count[]>`
    select r.key, count(s.id)::int as n
    from (values ('library'), ('candidate'), ('reference')) as r (key)
    left join screens s on s.score_route = r.key and ${current}
    group by r.key order by array_position(array['library', 'candidate', 'reference'], r.key)`;
  const [flows] = await sql<{ n: number }[]>`
    select count(*)::int as n from flows where status = 'published'`;
  const candidatesByStatus = await sql<Count[]>`
    select status as key, count(*)::int as n from explorer_candidates group by 1 order by n desc`;
  return {
    apps: apps?.n ?? 0,
    appsByCategory,
    appsByPlatform,
    screens: screens?.n ?? 0,
    screensByPlatform,
    screensByType,
    screensByRoute,
    flows: flows?.n ?? 0,
    candidatesByStatus,
  };
}

export interface TaggingEval {
  id: string;
  tagger: string;
  model: string | null;
  labels: number;
  screen_type_accuracy: number;
  elements_precision: number;
  elements_recall: number;
  elements_f1: number;
  created_at: Date;
}

export async function latestEvals(sql: Sql, limit = 5): Promise<TaggingEval[]> {
  return sql<TaggingEval[]>`
    select id, tagger, model, labels, screen_type_accuracy, elements_precision, elements_recall,
           elements_f1, created_at
    from tagging_evals order by created_at desc limit ${limit}`;
}

export async function goldCount(sql: Sql): Promise<number> {
  const [r] = await sql<{ n: number }[]>`select count(*)::int as n from gold_labels`;
  return r?.n ?? 0;
}

export interface TaggingData {
  lowConfidence: number;
  evals: TaggingEval[];
  gold: number;
}

export async function tagging(sql: Sql): Promise<TaggingData> {
  const [low] = await sql<{ n: number }[]>`
    select count(*)::int as n from screens
    where superseded_at is null and status = 'published' and tag_confidence < 0.6`;
  return { lowConfidence: low?.n ?? 0, evals: await latestEvals(sql), gold: await goldCount(sql) };
}

export interface SpendWindow {
  d7: number;
  d30: number;
}

export interface CostData {
  explorer: SpendWindow;
  presses: SpendWindow;
  aiByFeature: { feature: string; d7: number; d30: number }[];
  aiToday: number;
  alerts: { day: string; feature: string; spent_cents: number; budget_cents: number }[];
}

export async function costs(sql: Sql): Promise<CostData> {
  const [explorer] = await sql<SpendWindow[]>`
    select coalesce(sum(cost_cents) filter (where created_at > now() - interval '7 days'), 0)::float8 as d7,
           coalesce(sum(cost_cents), 0)::float8 as d30
    from explorer_jobs where created_at > now() - interval '30 days'`;
  // presses.cost_cents is not granted to members; the function checks the admin role.
  const [presses] = await sql<SpendWindow[]>`select d7, d30 from admin_press_spend()`;
  const aiByFeature = await sql<{ feature: string; d7: number; d30: number }[]>`
    select feature,
           coalesce(sum(cost_cents) filter (where created_at > now() - interval '7 days'), 0)::float8 as d7,
           coalesce(sum(cost_cents), 0)::float8 as d30
    from ai_usage where created_at > now() - interval '30 days' group by feature order by d30 desc`;
  const [today] = await sql<{ c: number }[]>`
    select coalesce(sum(cost_cents), 0)::float8 as c from ai_usage
    where created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'`;
  const alerts = await sql<
    { day: string; feature: string; spent_cents: number; budget_cents: number }[]
  >`
    select to_char(day, 'YYYY-MM-DD') as day, feature, spent_cents::float8 as spent_cents, budget_cents
    from budget_alerts order by day desc, feature limit 10`;
  return {
    explorer: explorer ?? { d7: 0, d30: 0 },
    presses: presses ?? { d7: 0, d30: 0 },
    aiByFeature,
    aiToday: today?.c ?? 0,
    alerts,
  };
}

export interface Takedown {
  id: string;
  contact: string;
  url: string;
  reason: string;
  created_at: Date;
  hours: number;
}

export async function openTakedowns(sql: Sql): Promise<Takedown[]> {
  return sql<Takedown[]>`
    select id, contact, url, left(reason, 200) as reason, created_at,
           (extract(epoch from now() - created_at) / 3600)::float8 as hours
    from takedown_requests where status = 'open' order by created_at limit 50`;
}

export interface StaffMember {
  id: string;
  handle: string | null;
  name: string | null;
  role: 'curator' | 'admin';
  created_at: Date;
}

export interface UsersData {
  byRole: Count[];
  staff: StaffMember[];
}

export async function users(sql: Sql): Promise<UsersData> {
  const byRole = await sql<Count[]>`
    select r.key, count(p.id)::int as n
    from (values ('member'), ('creator'), ('curator'), ('admin')) as r (key)
    left join profiles p on p.role = r.key
    group by r.key order by array_position(array['member', 'creator', 'curator', 'admin'], r.key)`;
  const staff = await sql<StaffMember[]>`
    select id, handle, name, role, created_at from profiles
    where role in ('admin', 'curator') order by role, handle nulls last limit 100`;
  return { byRole, staff };
}

export interface RedesignDraft {
  id: string;
  title: string;
  app: string;
  app_slug: string;
  visual_change: number;
  created_at: Date;
}

export async function redesignDrafts(sql: Sql): Promise<RedesignDraft[]> {
  return sql<RedesignDraft[]>`
    select r.id, r.title, a.name as app, a.slug as app_slug, r.visual_change, r.created_at
    from redesign_posts r join apps a on a.id = r.app_id
    where r.status = 'draft' order by r.created_at desc limit 20`;
}
