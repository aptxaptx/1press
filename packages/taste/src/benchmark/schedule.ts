/**
 * Monthly benchmark schedule (P3-06). A month's run starts on the 1st (UTC), voting stays open
 * until the last day, and the report publishes when the month closes. All decisions are pure
 * functions of the clock and the stored month status, so a cron job can call them any number of
 * times a day and stay idempotent.
 */

export type MonthStatus = 'scheduled' | 'running' | 'voting' | 'closed';

export function monthKey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function previousMonth(key: string): string {
  const [y, m] = key.split('-').map(Number) as [number, number];
  return monthKey(new Date(Date.UTC(y, m - 2, 1)));
}

export function monthBounds(key: string): { start: Date; end: Date } {
  const [y, m] = key.split('-').map(Number) as [number, number];
  return { start: new Date(Date.UTC(y, m - 1, 1)), end: new Date(Date.UTC(y, m, 1)) };
}

export type ScheduleAction =
  | { kind: 'start-run'; month: string }
  | { kind: 'open-voting'; month: string }
  | { kind: 'close-and-report'; month: string }
  | { kind: 'none' };

/**
 * What the cron job should do now. `months` maps month keys to their stored status; `runComplete`
 * says whether every model x brief x condition run of the current month exists.
 */
export function nextAction(
  now: Date,
  months: Record<string, MonthStatus>,
  runComplete: boolean,
): ScheduleAction {
  const current = monthKey(now);
  const prev = previousMonth(current);
  const prevStatus = months[prev];
  if (prevStatus && prevStatus !== 'closed') return { kind: 'close-and-report', month: prev };
  const status = months[current];
  if (!status || status === 'scheduled') return { kind: 'start-run', month: current };
  if (status === 'running')
    return runComplete
      ? { kind: 'open-voting', month: current }
      : { kind: 'start-run', month: current };
  return { kind: 'none' };
}

/** Cron expression for the scheduler: hourly at minute 7, so a missed hour self-heals. */
export const BENCHMARK_CRON = '7 * * * *';
