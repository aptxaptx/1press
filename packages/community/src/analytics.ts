/**
 * Creator analytics (CLAUDE.md section 15, P6-08). Pure aggregation over pull rows, in the same
 * shape as the SQL function creator_analytics(p_days, p_top), so the studio can render either.
 * Days are UTC calendar days; the window is the last `days` days including today.
 */

export const PULL_SOURCES = ['copy', 'mcp', 'api', 'export', 'ai_app'] as const;
export type PullSource = (typeof PULL_SOURCES)[number];

export interface PullEvent {
  created_at: string | Date;
  source: PullSource;
  client: string | null;
  item_type: string;
  item_id: string | null;
}

export type SourceCounts = Record<PullSource, number>;

export interface DayPoint extends SourceCounts {
  /** YYYY-MM-DD (UTC). */
  date: string;
  total: number;
}

export interface TopItem {
  itemType: string;
  itemId: string;
  pulls: number;
}

export interface ClientCount {
  /** AI app or tool name as logged; 'unknown' when empty. */
  client: string;
  pulls: number;
}

export interface CreatorAnalytics {
  days: number;
  from: string;
  to: string;
  series: DayPoint[];
  totals: SourceCounts & { all: number };
  topItems: TopItem[];
  /** "Where your taste is used": pulls by client. */
  clients: ClientCount[];
  /** Every pull given, inside or outside the window. */
  allTime: number;
}

export interface AnalyticsOptions {
  days?: number;
  now?: Date;
  top?: number;
}

const DAY_MS = 86_400_000;
export const MAX_ANALYTICS_DAYS = 366;

/** YYYY-MM-DD of a moment in UTC. */
export function utcDay(at: string | Date): string {
  return new Date(at).toISOString().slice(0, 10);
}

function emptyCounts(): SourceCounts {
  return { copy: 0, mcp: 0, api: 0, export: 0, ai_app: 0 };
}

/** Clamp the window like the SQL function: 1 to 366 days, default 30. */
export function clampDays(days: number | undefined): number {
  if (days === undefined || !Number.isFinite(days)) return 30;
  return Math.max(1, Math.min(MAX_ANALYTICS_DAYS, Math.trunc(days)));
}

/** The UTC dates of the window, oldest first. */
export function windowDates(days: number, now: Date = new Date()): string[] {
  const n = clampDays(days);
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--)
    out.push(new Date(today - i * DAY_MS).toISOString().slice(0, 10));
  return out;
}

/** Codepoint string comparison, matching Postgres "C"-like ordering for ASCII ids and names. */
function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function creatorAnalytics(
  rows: readonly PullEvent[],
  opts: AnalyticsOptions = {},
): CreatorAnalytics {
  const dates = windowDates(clampDays(opts.days), opts.now ?? new Date());
  const from = dates[0]!;
  const to = dates[dates.length - 1]!;
  const byDay = new Map<string, DayPoint>(
    dates.map((date) => [date, { date, ...emptyCounts(), total: 0 }]),
  );
  const totals = { ...emptyCounts(), all: 0 };
  const items = new Map<string, TopItem>();
  const clients = new Map<string, number>();

  for (const r of rows) {
    const day = byDay.get(utcDay(r.created_at));
    if (!day) continue;
    day[r.source] += 1;
    day.total += 1;
    totals[r.source] += 1;
    totals.all += 1;
    if (r.item_id) {
      const key = `${r.item_type}\u0000${r.item_id}`;
      const it = items.get(key) ?? { itemType: r.item_type, itemId: r.item_id, pulls: 0 };
      it.pulls += 1;
      items.set(key, it);
    }
    const client = r.client && r.client.length > 0 ? r.client : 'unknown';
    clients.set(client, (clients.get(client) ?? 0) + 1);
  }

  const top = Math.max(0, Math.trunc(opts.top ?? 10));
  const topItems = [...items.values()]
    .sort((a, b) => b.pulls - a.pulls || cmp(a.itemType, b.itemType) || cmp(a.itemId, b.itemId))
    .slice(0, top);
  const clientList = [...clients.entries()]
    .map(([client, pulls]) => ({ client, pulls }))
    .sort((a, b) => b.pulls - a.pulls || cmp(a.client, b.client));

  return {
    days: dates.length,
    from,
    to,
    series: dates.map((d) => byDay.get(d)!),
    totals,
    topItems,
    clients: clientList,
    allTime: rows.length,
  };
}

/** Share of pulls per source, 0 to 1, for the legend. Zero when there are no pulls. */
export function sourceShares(totals: SourceCounts & { all: number }): SourceCounts {
  const out = emptyCounts();
  if (totals.all === 0) return out;
  for (const s of PULL_SOURCES) out[s] = totals[s] / totals.all;
  return out;
}
