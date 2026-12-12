import { hostname } from 'node:os';
import { Redis } from '@upstash/redis';
import { config, isLive } from '../config';
import { errorMessage, NonRetryableError } from './core';
import { PgQueue } from './pg';
import { RedisQueue, type RedisLike } from './redis';
import type { Job, JobOutcome, Queue, QueueClock } from './types';

export * from './types';
export {
  NonRetryableError,
  backoffMs,
  BACKOFF_BASE_MS,
  BACKOFF_CAP_MS,
  DEFAULT_MAX_ATTEMPTS,
} from './core';
export { PgQueue } from './pg';
export { RedisQueue, type RedisLike } from './redis';

let shared: Queue | undefined;

/** The process-wide queue: Upstash Redis when its keys exist, else Postgres (D-06). */
export function queue(clock?: QueueClock): Queue {
  if (clock) return makeQueue(clock);
  return (shared ??= makeQueue());
}

function makeQueue(clock: QueueClock = {}): Queue {
  if (isLive('redis')) {
    const client = new Redis({ url: config.redis.url, token: config.redis.token });
    return new RedisQueue(client as unknown as RedisLike, clock);
  }
  return new PgQueue(undefined, clock);
}

export type Handler<P = unknown> = (job: Job<P>) => Promise<JobOutcome | void>;

export interface RunWorkerOptions {
  queue: Queue;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  handlers: Record<string, Handler<any>>;
  /** Jobs run at once by this process. Default 1. */
  concurrency?: number;
  /** Sleep between empty polls, ms. Default 1000. */
  pollMs?: number;
  signal?: AbortSignal;
  workerId?: string;
  /** Requeue jobs running longer than this (crashed workers). Default 15 min; 0 disables. */
  stuckAfterMs?: number;
  /** How often to look for stuck jobs, ms. Default 60 s. */
  stuckCheckEveryMs?: number;
  log?: (msg: string, extra?: Record<string, unknown>) => void;
}

export interface WorkerSummary {
  completed: number;
  failed: number;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const t = setTimeout(done, ms);
    function done() {
      clearTimeout(t);
      signal?.removeEventListener('abort', done);
      resolve();
    }
    signal?.addEventListener('abort', done, { once: true });
  });
}

/**
 * Poll the queue and run handlers until `signal` aborts, then wait for in-flight jobs (graceful
 * stop). Handler errors become `fail()`; a `NonRetryableError` goes straight to dead.
 */
export async function runWorker(opts: RunWorkerOptions): Promise<WorkerSummary> {
  const { queue: q, handlers, signal } = opts;
  const concurrency = Math.max(1, opts.concurrency ?? 1);
  const pollMs = opts.pollMs ?? 1000;
  const workerId =
    opts.workerId ?? `${hostname()}:${process.pid}:${Math.random().toString(36).slice(2, 8)}`;
  const stuckAfterMs = opts.stuckAfterMs ?? 15 * 60_000;
  const stuckEvery = opts.stuckCheckEveryMs ?? 60_000;
  const log = opts.log ?? (() => undefined);
  const kinds = Object.keys(handlers);
  const summary: WorkerSummary = { completed: 0, failed: 0 };
  const active = new Set<Promise<void>>();
  let lastStuckCheck = 0;

  // Fail the job before stuck recovery so the slot frees even if the handler never returns.
  const jobTimeoutMs =
    stuckAfterMs > 60_000 ? stuckAfterMs - 60_000 : stuckAfterMs > 0 ? stuckAfterMs : 0;

  const run = async (job: Job) => {
    const handler = handlers[job.kind];
    try {
      if (!handler) throw new NonRetryableError(`no handler for kind ${job.kind}`);
      const work = Promise.resolve(handler(job)).then((o) => o ?? {});
      const outcome =
        jobTimeoutMs > 0
          ? await Promise.race([
              work,
              sleep(jobTimeoutMs, signal).then(() => {
                throw new Error(`job timeout after ${jobTimeoutMs}ms`);
              }),
            ])
          : await work;
      await q.complete(job.id, outcome);
      summary.completed++;
      log('job done', { id: job.id, kind: job.kind });
    } catch (e) {
      const retryable = !(e instanceof NonRetryableError);
      const costCents = (e as { costCents?: unknown })?.costCents;
      try {
        const r = await q.fail(job.id, errorMessage(e), {
          retryable,
          costCents: typeof costCents === 'number' ? costCents : undefined,
        });
        log('job failed', { id: job.id, kind: job.kind, attempt: job.attempts, next: r.status });
      } catch (fe) {
        log('could not record failure', { id: job.id, error: errorMessage(fe) });
      }
      summary.failed++;
    }
  };

  if (!kinds.length) log('worker has no handlers; idling until stopped');
  while (!signal?.aborted) {
    if (stuckAfterMs > 0 && Date.now() - lastStuckCheck >= stuckEvery) {
      lastStuckCheck = Date.now();
      try {
        const n = await q.recoverStuck(stuckAfterMs);
        if (n) log('recovered stuck jobs', { count: n });
      } catch (e) {
        log('recoverStuck failed', { error: errorMessage(e) });
      }
    }
    if (active.size >= concurrency) {
      // Race a short sleep so stuck recovery still runs when every slot is hung
      // inside a handler (otherwise Promise.race(active) never resolves).
      await Promise.race([...active, sleep(Math.min(pollMs, stuckEvery), signal)]);
      continue;
    }
    let job: Job | null = null;
    if (kinds.length) {
      try {
        job = await q.claim(kinds, workerId);
      } catch (e) {
        log('claim failed', { error: errorMessage(e) });
      }
    }
    if (!job) {
      await sleep(pollMs, signal);
      continue;
    }
    const p = run(job).finally(() => active.delete(p));
    active.add(p);
  }
  // Do not wait forever for hung handlers after abort (e.g. stuck recovery exit).
  if (active.size) {
    await Promise.race([Promise.all(active), sleep(15_000, undefined)]);
    if (active.size) log('leaving hung handlers after shutdown', { count: active.size });
  }
  return summary;
}
