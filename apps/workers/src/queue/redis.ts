import { randomUUID } from 'node:crypto';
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

/**
 * The subset of the @upstash/redis client this driver uses. The real client satisfies it at
 * runtime; tests use an in-memory fake with the same shape.
 */
export interface RedisLike {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, opts?: { nx: true }): Promise<unknown>;
  del(...keys: string[]): Promise<number>;
  zadd(key: string, scoreMember: { score: number; member: string }): Promise<number | null>;
  zrange(
    key: string,
    min: number | '-inf',
    max: number | '+inf',
    opts: { byScore: true; offset: number; count: number },
  ): Promise<string[]>;
  zrem(key: string, ...members: string[]): Promise<number>;
  sadd(key: string, member: string): Promise<number>;
  smembers(key: string): Promise<string[]>;
  lpush(key: string, ...elements: string[]): Promise<number>;
  lrange(key: string, start: number, stop: number): Promise<string[]>;
  lrem(key: string, count: number, element: string): Promise<number>;
  hincrby(key: string, field: string, increment: number): Promise<number>;
  hgetall(key: string): Promise<Record<string, unknown> | null>;
}

/** Stored job document (JSON under `<prefix>job:<id>`). Dates are epoch ms. */
interface Doc {
  id: string;
  kind: string;
  stage: string;
  payload: unknown;
  appId: string | null;
  idempotencyKey: string | null;
  status: JobStatus;
  attempts: number;
  maxAttempts: number;
  priority: number;
  runAfter: number;
  costCents: number;
  error: string | null;
  timings: JobTimings;
  result: unknown;
  lockedAt: number | null;
  lockedBy: string | null;
  createdAt: number;
}

const CLAIM_SCAN = 20;
const SEP = '\t';

/**
 * Upstash Redis driver. Keys (all under `prefix`):
 * - job:<id>        JSON job document
 * - idem:<key>      job id, written with SET NX (idempotency)
 * - ready:<kind>    sorted set of "<priority>|<id>" scored by run_after ms
 * - running         sorted set of job ids scored by lock time (stuck-job recovery)
 * - dead            list of dead job ids
 * - kinds           set of every kind seen
 * - stats           hash "<kind>\t<status>" -> count
 * Ownership of a job moves by ZREM: only the caller that removes the member (result 1) proceeds,
 * so two claimers never get the same job without needing Lua.
 */
export class RedisQueue implements Queue {
  readonly driver = 'redis' as const;
  private readonly now: () => number;
  private readonly random: () => number;
  private readonly backoff: (attempt: number, random: () => number) => number;

  constructor(
    private readonly redis: RedisLike,
    clock: QueueClock = {},
    private readonly prefix = '1press:q:',
  ) {
    this.now = clock.now ?? Date.now;
    this.random = clock.random ?? Math.random;
    this.backoff = clock.backoff ?? backoffMs;
  }

  private k(...parts: string[]): string {
    return this.prefix + parts.join(':');
  }

  private member(d: Pick<Doc, 'priority' | 'id'>): string {
    return `${d.priority}|${d.id}`;
  }

  private async load(id: string): Promise<Doc | null> {
    const raw = await this.redis.get<Doc | string>(this.k('job', id));
    if (raw == null) return null;
    return typeof raw === 'string' ? (JSON.parse(raw) as Doc) : raw;
  }

  private async save(d: Doc): Promise<void> {
    await this.redis.set(this.k('job', d.id), JSON.stringify(d));
  }

  private async bump(kind: string, from: JobStatus | null, to: JobStatus): Promise<void> {
    if (from === to) return;
    if (from) await this.redis.hincrby(this.k('stats'), `${kind}${SEP}${from}`, -1);
    await this.redis.hincrby(this.k('stats'), `${kind}${SEP}${to}`, 1);
  }

  async enqueue<P>(kind: string, payload: P, opts: EnqueueOptions = {}): Promise<EnqueueResult> {
    const now = this.now();
    const d: Doc = {
      id: randomUUID(),
      kind,
      stage: opts.stage ?? kind,
      payload: payload ?? null,
      appId: opts.appId ?? null,
      idempotencyKey: opts.idempotencyKey ?? null,
      status: 'queued',
      attempts: 0,
      maxAttempts: opts.maxAttempts ?? DEFAULT_MAX_ATTEMPTS,
      priority: opts.priority ?? 0,
      runAfter: opts.runAfter ? opts.runAfter.getTime() : now + (opts.delayMs ?? 0),
      costCents: 0,
      error: null,
      timings: { queued_at: now },
      result: null,
      lockedAt: null,
      lockedBy: null,
      createdAt: now,
    };
    if (d.idempotencyKey) {
      const ok = await this.redis.set(this.k('idem', d.idempotencyKey), d.id, { nx: true });
      if (ok == null) {
        const existing = await this.redis.get<string>(this.k('idem', d.idempotencyKey));
        if (existing) return { id: String(existing), created: false };
      }
    }
    await this.save(d);
    await this.redis.sadd(this.k('kinds'), kind);
    await this.redis.zadd(this.k('ready', kind), { score: d.runAfter, member: this.member(d) });
    await this.bump(kind, null, 'queued');
    return { id: d.id, created: true };
  }

  async claim<P = unknown>(
    kinds: readonly string[] | undefined,
    workerId: string,
  ): Promise<Job<P> | null> {
    const now = this.now();
    const list = kinds && kinds.length ? [...kinds] : await this.redis.smembers(this.k('kinds'));
    const candidates: { kind: string; member: string; priority: number; order: number }[] = [];
    for (const kind of list) {
      const members = await this.redis.zrange(this.k('ready', kind), '-inf', now, {
        byScore: true,
        offset: 0,
        count: CLAIM_SCAN,
      });
      members.forEach((m, order) => {
        const priority = Number(String(m).split('|', 1)[0]) || 0;
        candidates.push({ kind, member: String(m), priority, order });
      });
    }
    candidates.sort((a, b) => b.priority - a.priority || a.order - b.order);
    for (const c of candidates) {
      if ((await this.redis.zrem(this.k('ready', c.kind), c.member)) !== 1) continue;
      const id = c.member.slice(c.member.indexOf('|') + 1);
      const d = await this.load(id);
      if (!d || d.status !== 'queued') continue;
      d.status = 'running';
      d.attempts += 1;
      d.lockedAt = now;
      d.lockedBy = workerId;
      d.timings = startTimings(d.timings, d.createdAt, now);
      await this.save(d);
      await this.redis.zadd(this.k('running'), { score: now, member: d.id });
      await this.bump(d.kind, 'queued', 'running');
      return toJob<P>(d);
    }
    return null;
  }

  /** Take ownership of a running job by removing it from the running set. */
  private async takeRunning(id: string): Promise<Doc | null> {
    if ((await this.redis.zrem(this.k('running'), id)) !== 1) return null;
    const d = await this.load(id);
    return d && d.status === 'running' ? d : null;
  }

  async complete(id: string, outcome: JobOutcome = {}): Promise<boolean> {
    const d = await this.takeRunning(id);
    if (!d) return false;
    const now = this.now();
    d.status = 'done';
    d.costCents += Math.round(outcome.costCents ?? 0);
    d.result = outcome.result ?? null;
    d.error = null;
    d.timings = finishTimings(d.timings, now, true, true);
    d.lockedAt = null;
    d.lockedBy = null;
    await this.save(d);
    await this.bump(d.kind, 'running', 'done');
    return true;
  }

  async fail(id: string, error: string, opts: FailOptions = {}): Promise<FailResult> {
    const d = await this.takeRunning(id);
    if (!d) return { status: 'ignored' };
    const now = this.now();
    const retry = opts.retryable !== false && d.attempts < d.maxAttempts;
    d.error = error;
    d.costCents += Math.round(opts.costCents ?? 0);
    d.timings = finishTimings(d.timings, now, false, !retry);
    d.lockedAt = null;
    d.lockedBy = null;
    if (retry) {
      d.status = 'queued';
      d.runAfter = now + this.backoff(d.attempts, this.random);
      await this.save(d);
      await this.redis.zadd(this.k('ready', d.kind), { score: d.runAfter, member: this.member(d) });
      await this.bump(d.kind, 'running', 'queued');
      return { status: 'queued', runAfter: new Date(d.runAfter) };
    }
    d.status = 'dead';
    await this.save(d);
    await this.redis.lpush(this.k('dead'), d.id);
    await this.bump(d.kind, 'running', 'dead');
    return { status: 'dead' };
  }

  async stats(): Promise<QueueStats> {
    const raw = (await this.redis.hgetall(this.k('stats'))) ?? {};
    const stats = emptyStats();
    for (const [field, n] of Object.entries(raw)) {
      const [kind, status] = field.split(SEP) as [string, JobStatus];
      addStat(stats, kind, status, Number(n));
    }
    return stats;
  }

  async replayDead(filter: DeadFilter = {}): Promise<number> {
    const ids = (await this.redis.lrange(this.k('dead'), 0, -1)).map(String);
    const wanted = filter.ids ? new Set(filter.ids) : null;
    const now = this.now();
    let n = 0;
    for (const id of new Set(ids)) {
      if (wanted && !wanted.has(id)) continue;
      const d = await this.load(id);
      if (!d || d.status !== 'dead') continue;
      if (filter.kind && d.kind !== filter.kind) continue;
      if (filter.appId && d.appId !== filter.appId) continue;
      if ((await this.redis.lrem(this.k('dead'), 0, id)) < 1) continue;
      d.status = 'queued';
      d.attempts = 0;
      d.error = null;
      d.runAfter = now;
      await this.save(d);
      await this.redis.zadd(this.k('ready', d.kind), { score: now, member: this.member(d) });
      await this.bump(d.kind, 'dead', 'queued');
      n++;
    }
    return n;
  }

  async recoverStuck(olderThanMs: number): Promise<number> {
    const now = this.now();
    const ids = await this.redis.zrange(this.k('running'), '-inf', now - olderThanMs, {
      byScore: true,
      offset: 0,
      count: 1000,
    });
    let n = 0;
    for (const raw of ids) {
      const d = await this.takeRunning(String(raw));
      if (!d) continue;
      const dead = d.attempts >= d.maxAttempts;
      d.error = `stuck: no heartbeat from ${d.lockedBy ?? 'unknown worker'}`;
      d.lockedAt = null;
      d.lockedBy = null;
      d.runAfter = now;
      d.status = dead ? 'dead' : 'queued';
      await this.save(d);
      if (dead) await this.redis.lpush(this.k('dead'), d.id);
      else await this.redis.zadd(this.k('ready', d.kind), { score: now, member: this.member(d) });
      await this.bump(d.kind, 'running', d.status);
      n++;
    }
    return n;
  }

  async get<P = unknown>(id: string): Promise<JobRecord<P> | null> {
    const d = await this.load(id);
    if (!d) return null;
    return {
      ...toJob<P>(d),
      status: d.status,
      runAfter: new Date(d.runAfter),
      costCents: d.costCents,
      error: d.error,
      timings: d.timings,
      result: d.result,
      lockedAt: d.lockedAt == null ? null : new Date(d.lockedAt),
      lockedBy: d.lockedBy,
      createdAt: new Date(d.createdAt),
    };
  }
}

function toJob<P>(d: Doc): Job<P> {
  return {
    id: d.id,
    kind: d.kind,
    stage: d.stage,
    payload: d.payload as P,
    appId: d.appId,
    attempts: d.attempts,
    maxAttempts: d.maxAttempts,
    idempotencyKey: d.idempotencyKey,
    priority: d.priority,
  };
}
