import { JOB_STATUSES, type JobStatus, type JobTimings, type QueueStats } from './types';

/** Throw from a handler to send the job straight to dead, without retries. */
export class NonRetryableError extends Error {
  readonly retryable = false;
  constructor(message: string) {
    super(message);
    this.name = 'NonRetryableError';
  }
}

export const BACKOFF_BASE_MS = 30_000;
export const BACKOFF_CAP_MS = 60 * 60_000;
export const DEFAULT_MAX_ATTEMPTS = 3;

/**
 * Delay before retry after failed attempt `attempt` (1-based):
 * min(30s * 4^(attempt-1), 1h), with +-20% jitter so retries of a burst spread out.
 */
export function backoffMs(attempt: number, random: () => number = Math.random): number {
  const base = Math.min(BACKOFF_BASE_MS * 4 ** Math.max(0, attempt - 1), BACKOFF_CAP_MS);
  return Math.round(base * (0.8 + 0.4 * random()));
}

export function startTimings(t: JobTimings, queuedAt: number, now: number): JobTimings {
  const queued = t.queued_at ?? queuedAt;
  return {
    ...t,
    queued_at: queued,
    started_at: t.started_at ?? now,
    wait_ms: t.wait_ms ?? Math.max(0, now - queued),
    last_started_at: now,
  };
}

export function finishTimings(t: JobTimings, now: number, ok: boolean, final: boolean): JobTimings {
  const start = t.last_started_at ?? now;
  const attempts = [...(t.attempts ?? []), { start, end: now, ok }];
  const next: JobTimings = { ...t, attempts, run_ms: (t.run_ms ?? 0) + Math.max(0, now - start) };
  if (final) {
    next.finished_at = now;
    next.total_ms = Math.max(0, now - (t.queued_at ?? start));
  }
  return next;
}

export function emptyStats(): QueueStats {
  return { total: 0, byStatus: zeroCounts(), byKind: {} };
}

export function zeroCounts(): Record<JobStatus, number> {
  return Object.fromEntries(JOB_STATUSES.map((s) => [s, 0])) as Record<JobStatus, number>;
}

export function addStat(stats: QueueStats, kind: string, status: JobStatus, n: number): void {
  if (!n) return;
  stats.total += n;
  stats.byStatus[status] += n;
  const k = (stats.byKind[kind] ??= zeroCounts());
  k[status] += n;
}

export function errorMessage(e: unknown): string {
  const msg =
    e instanceof Error ? `${e.name === 'Error' ? '' : `${e.name}: `}${e.message}` : String(e);
  return msg.slice(0, 2000);
}
