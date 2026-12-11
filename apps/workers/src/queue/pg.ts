import { db, type Sql } from '@1press/db';
import {
  addStat,
  backoffMs,
  DEFAULT_MAX_ATTEMPTS,
  emptyStats,
  finishTimings,
  startTimings,
} from './core';
import type {
  DeadFilter,
  EnqueueOptions,
  EnqueueResult,
  FailOptions,
  FailResult,
  Job,
  JobOutcome,
  JobRecord,
  JobStatus,
  JobTimings,
  Queue,
  QueueClock,
  QueueStats,
} from './types';

interface Row {
  id: string;
  app_id: string | null;
  kind: string;
  stage: string;
  payload: unknown;
  idempotency_key: string | null;
  status: JobStatus;
  attempts: number;
  max_attempts: number;
  priority: number;
  run_after: Date;
  cost_cents: number;
  error: string | null;
  timings: JobTimings | null;
  result: unknown;
  locked_at: Date | null;
  locked_by: string | null;
  created_at: Date;
}

function toJob<P>(r: Row): Job<P> {
  return {
    id: r.id,
    kind: r.kind,
    stage: r.stage,
    payload: r.payload as P,
    appId: r.app_id,
    attempts: r.attempts,
    maxAttempts: r.max_attempts,
    idempotencyKey: r.idempotency_key,
    priority: r.priority,
  };
}

function toRecord<P>(r: Row): JobRecord<P> {
  return {
    ...toJob<P>(r),
    status: r.status,
    runAfter: r.run_after,
    costCents: r.cost_cents,
    error: r.error,
    timings: r.timings ?? {},
    result: r.result,
    lockedAt: r.locked_at,
    lockedBy: r.locked_by,
    createdAt: r.created_at,
  };
}

/**
 * Postgres driver over public.explorer_jobs (D-06). Claims use FOR UPDATE SKIP LOCKED so any
 * number of workers can poll the same table without double-claiming. All times come from the
 * injected clock so tests can move time.
 */
export class PgQueue implements Queue {
  readonly driver = 'pg' as const;
  private readonly now: () => number;
  private readonly random: () => number;
  private readonly backoff: (attempt: number, random: () => number) => number;

  constructor(
    private readonly sql: Sql = db(),
    clock: QueueClock = {},
  ) {
    this.now = clock.now ?? Date.now;
    this.random = clock.random ?? Math.random;
    this.backoff = clock.backoff ?? backoffMs;
  }

  /** jsonb parameter; postgres.js serializes it (never pre-stringify, or it is stored as a string). */
  private json(v: unknown) {
    return this.sql.json((v ?? null) as Parameters<Sql['json']>[0]);
  }

  async enqueue<P>(kind: string, payload: P, opts: EnqueueOptions = {}): Promise<EnqueueResult> {
    const now = this.now();
    const runAfter = opts.runAfter ?? new Date(now + (opts.delayMs ?? 0));
    const key = opts.idempotencyKey ?? null;
    const timings: JobTimings = { queued_at: now };
    const inserted = await this.sql<{ id: string }[]>`
      insert into public.explorer_jobs
        (app_id, kind, stage, payload, idempotency_key, max_attempts, priority, run_after, timings, created_at, updated_at)
      values
        (${opts.appId ?? null}, ${kind}, ${opts.stage ?? kind}, ${this.json(payload)}, ${key},
         ${opts.maxAttempts ?? DEFAULT_MAX_ATTEMPTS}, ${opts.priority ?? 0}, ${runAfter},
         ${this.json(timings)}, ${new Date(now)}, ${new Date(now)})
      on conflict (idempotency_key) do nothing
      returning id`;
    if (inserted[0]) return { id: inserted[0].id, created: true };
    const [existing] = await this.sql<{ id: string }[]>`
      select id from public.explorer_jobs where idempotency_key = ${key}`;
    if (!existing) throw new Error(`enqueue: conflict on idempotency key ${key} but no row found`);
    return { id: existing.id, created: false };
  }

  async claim<P = unknown>(
    kinds: readonly string[] | undefined,
    workerId: string,
  ): Promise<Job<P> | null> {
    const now = this.now();
    const filter =
      kinds && kinds.length ? this.sql`and kind in ${this.sql(kinds as string[])}` : this.sql``;
    return (await this.sql.begin(async (tx) => {
      const [row] = await tx<Row[]>`
        select * from public.explorer_jobs
        where status = 'queued' and run_after <= ${new Date(now)} ${filter}
        order by priority desc, run_after, created_at
        limit 1
        for update skip locked`;
      if (!row) return null;
      const timings = startTimings(row.timings ?? {}, row.created_at.getTime(), now);
      const [claimed] = await tx<Row[]>`
        update public.explorer_jobs
        set status = 'running', attempts = attempts + 1, locked_at = ${new Date(now)}, locked_by = ${workerId},
            timings = ${this.json(timings)}, updated_at = ${new Date(now)}
        where id = ${row.id}
        returning *`;
      return claimed ? toJob<P>(claimed) : null;
    })) as Job<P> | null;
  }

  async complete(id: string, outcome: JobOutcome = {}): Promise<boolean> {
    const now = this.now();
    return (await this.sql.begin(async (tx) => {
      const [row] = await tx<Row[]>`
        select * from public.explorer_jobs where id = ${id} and status = 'running' for update`;
      if (!row) return false;
      const timings = finishTimings(row.timings ?? {}, now, true, true);
      await tx`
        update public.explorer_jobs
        set status = 'done', cost_cents = cost_cents + ${Math.round(outcome.costCents ?? 0)},
            result = ${this.json(outcome.result)}, error = null, timings = ${this.json(timings)},
            locked_at = null, locked_by = null, updated_at = ${new Date(now)}
        where id = ${id}`;
      return true;
    })) as boolean;
  }

  async fail(id: string, error: string, opts: FailOptions = {}): Promise<FailResult> {
    const now = this.now();
    return (await this.sql.begin(async (tx) => {
      const [row] = await tx<Row[]>`
        select * from public.explorer_jobs where id = ${id} and status = 'running' for update`;
      if (!row) return { status: 'ignored' } as FailResult;
      const retry = opts.retryable !== false && row.attempts < row.max_attempts;
      const timings = finishTimings(row.timings ?? {}, now, false, !retry);
      const runAfter = retry
        ? new Date(now + this.backoff(row.attempts, this.random))
        : row.run_after;
      await tx`
        update public.explorer_jobs
        set status = ${retry ? 'queued' : 'dead'}, run_after = ${runAfter}, error = ${error},
            cost_cents = cost_cents + ${Math.round(opts.costCents ?? 0)}, timings = ${this.json(timings)},
            locked_at = null, locked_by = null, updated_at = ${new Date(now)}
        where id = ${id}`;
      return (retry ? { status: 'queued', runAfter } : { status: 'dead' }) as FailResult;
    })) as FailResult;
  }

  async stats(): Promise<QueueStats> {
    const rows = await this.sql<{ kind: string; status: JobStatus; n: number }[]>`
      select kind, status, count(*)::int as n from public.explorer_jobs group by kind, status`;
    const stats = emptyStats();
    for (const r of rows) addStat(stats, r.kind, r.status, r.n);
    return stats;
  }

  async replayDead(filter: DeadFilter = {}): Promise<number> {
    if (filter.ids && !filter.ids.length) return 0;
    const now = new Date(this.now());
    const byKind = filter.kind ? this.sql`and kind = ${filter.kind}` : this.sql``;
    const byApp = filter.appId ? this.sql`and app_id = ${filter.appId}` : this.sql``;
    const byIds = filter.ids ? this.sql`and id::text in ${this.sql(filter.ids)}` : this.sql``;
    const rows = await this.sql`
      update public.explorer_jobs
      set status = 'queued', attempts = 0, run_after = ${now}, error = null, updated_at = ${now}
      where status = 'dead' ${byKind} ${byApp} ${byIds}
      returning id`;
    return rows.length;
  }

  async recoverStuck(olderThanMs: number): Promise<number> {
    const now = this.now();
    const cutoff = new Date(now - olderThanMs);
    const rows = await this.sql`
      update public.explorer_jobs
      set status = case when attempts >= max_attempts then 'dead' else 'queued' end,
          error = 'stuck: no heartbeat from ' || coalesce(locked_by, 'unknown worker'),
          run_after = ${new Date(now)}, locked_at = null, locked_by = null, updated_at = ${new Date(now)}
      where status = 'running' and locked_at < ${cutoff}
      returning id`;
    return rows.length;
  }

  async get<P = unknown>(id: string): Promise<JobRecord<P> | null> {
    const [row] = await this.sql<Row[]>`select * from public.explorer_jobs where id = ${id}`;
    return row ? toRecord<P>(row) : null;
  }
}
