/**
 * Job queue contracts (P1-15, D-06). Two drivers implement `Queue` with identical semantics:
 * Postgres (explorer_jobs, FOR UPDATE SKIP LOCKED) and Upstash Redis (REST).
 */

export type JobStatus = 'queued' | 'running' | 'done' | 'failed' | 'dead';
export const JOB_STATUSES: readonly JobStatus[] = ['queued', 'running', 'done', 'failed', 'dead'];

export interface Job<P = unknown> {
  id: string;
  kind: string;
  stage: string;
  payload: P;
  appId: string | null;
  /** Attempts so far, including the current one once claimed. */
  attempts: number;
  maxAttempts: number;
  idempotencyKey: string | null;
  priority: number;
}

export interface EnqueueOptions {
  /** Duplicate keys are a no-op that returns the existing job id. */
  idempotencyKey?: string;
  appId?: string | null;
  /** Pipeline stage label; defaults to the job kind. */
  stage?: string;
  /** Absolute earliest run time. Wins over delayMs. */
  runAfter?: Date;
  delayMs?: number;
  /** Default 3. */
  maxAttempts?: number;
  /** Higher runs first among ready jobs; default 0. Never makes a job ready earlier. */
  priority?: number;
}

export interface JobOutcome {
  /** Added to the job's cost_cents (costs accumulate across attempts). */
  costCents?: number;
  result?: unknown;
}

export interface FailOptions {
  /** Default true. False sends the job straight to dead. */
  retryable?: boolean;
  /** Cost spent by the failed attempt; still recorded. */
  costCents?: number;
}

export interface EnqueueResult {
  id: string;
  created: boolean;
}

export type FailResult =
  { status: 'queued'; runAfter: Date } | { status: 'dead' } | { status: 'ignored' };

export interface QueueStats {
  total: number;
  byStatus: Record<JobStatus, number>;
  byKind: Record<string, Record<JobStatus, number>>;
}

export interface DeadFilter {
  kind?: string;
  ids?: string[];
  appId?: string;
}

/** Timing record stored on every job, epoch milliseconds. */
export interface JobTimings {
  queued_at?: number;
  /** First time any worker started the job. */
  started_at?: number;
  last_started_at?: number;
  finished_at?: number;
  /** queued -> first start. */
  wait_ms?: number;
  /** Sum of all attempt run times. */
  run_ms?: number;
  /** queued -> finished. */
  total_ms?: number;
  attempts?: { start: number; end: number; ok: boolean }[];
}

/** Full stored record, for inspection and admin views. */
export interface JobRecord<P = unknown> extends Job<P> {
  status: JobStatus;
  runAfter: Date;
  costCents: number;
  error: string | null;
  timings: JobTimings;
  result: unknown;
  lockedAt: Date | null;
  lockedBy: string | null;
  createdAt: Date;
}

export interface Queue {
  readonly driver: 'pg' | 'redis';
  enqueue<P>(kind: string, payload: P, opts?: EnqueueOptions): Promise<EnqueueResult>;
  /** Claim one ready job (any kind when `kinds` is empty). Never hands the same job to two claimers. */
  claim<P = unknown>(
    kinds: readonly string[] | undefined,
    workerId: string,
  ): Promise<Job<P> | null>;
  /** Mark a running job done. Returns false if the job was not running (e.g. recovered meanwhile). */
  complete(id: string, outcome?: JobOutcome): Promise<boolean>;
  /** Record a failed attempt: retry with backoff, or dead after max attempts / non-retryable. */
  fail(id: string, error: string, opts?: FailOptions): Promise<FailResult>;
  stats(): Promise<QueueStats>;
  /** Requeue dead jobs with attempts reset. Returns how many. */
  replayDead(filter?: DeadFilter): Promise<number>;
  /** Requeue (or kill, if out of attempts) jobs running longer than `olderThanMs`. Returns how many. */
  recoverStuck(olderThanMs: number): Promise<number>;
  get<P = unknown>(id: string): Promise<JobRecord<P> | null>;
}

export interface QueueClock {
  /** Epoch ms; injectable so tests can move time instead of waiting. */
  now?: () => number;
  /** 0..1; injectable for deterministic backoff jitter. */
  random?: () => number;
  /** Override retry delay for a failed attempt number (1-based). */
  backoff?: (attempt: number, random: () => number) => number;
}
