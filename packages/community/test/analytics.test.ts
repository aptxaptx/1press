import { describe, expect, it } from 'vitest';
import {
  clampDays,
  creatorAnalytics,
  sourceShares,
  windowDates,
  type PullEvent,
} from '../src/analytics';

const now = new Date('2026-12-11T15:00:00Z');
const pull = (at: string, over: Partial<PullEvent> = {}): PullEvent => ({
  created_at: at,
  source: 'copy',
  client: null,
  item_type: 'pattern',
  item_id: 'a',
  ...over,
});

describe('creator analytics', () => {
  it('builds a zero-filled UTC day window ending today', () => {
    expect(windowDates(3, now)).toEqual(['2026-12-09', '2026-12-10', '2026-12-11']);
    const a = creatorAnalytics([], { days: 7, now });
    expect(a.series).toHaveLength(7);
    expect(a.series.every((d) => d.total === 0 && d.copy === 0)).toBe(true);
    expect([a.from, a.to]).toEqual(['2026-12-05', '2026-12-11']);
    expect(a.totals.all).toBe(0);
  });

  it('clamps the window like the SQL function', () => {
    expect(clampDays(undefined)).toBe(30);
    expect(clampDays(0)).toBe(1);
    expect(clampDays(1000)).toBe(366);
  });

  it('counts by source per day and drops pulls outside the window', () => {
    const rows: PullEvent[] = [
      pull('2026-12-11T00:00:00Z'),
      pull('2026-12-11T23:59:59Z', { source: 'mcp', client: 'claude' }),
      pull('2026-12-10T12:00:00Z', { source: 'export', client: 'cursor' }),
      pull('2026-12-09T23:59:59Z', { source: 'ai_app', client: 'chatgpt' }),
      pull('2026-12-08T23:59:59Z', { source: 'api' }),
    ];
    const a = creatorAnalytics(rows, { days: 3, now });
    expect(a.series.map((d) => d.total)).toEqual([1, 1, 2]);
    expect(a.series[2]).toMatchObject({ copy: 1, mcp: 1, export: 0 });
    expect(a.totals).toEqual({ all: 4, copy: 1, mcp: 1, api: 0, export: 1, ai_app: 1 });
    expect(a.allTime).toBe(5);
    expect(a.series.reduce((s, d) => s + d.total, 0)).toBe(a.totals.all);
  });

  it('ranks top items and clients by pulls with stable tie-breaks', () => {
    const rows: PullEvent[] = [
      pull('2026-12-11T01:00:00Z', { item_id: 'b', client: 'cursor' }),
      pull('2026-12-11T02:00:00Z', { item_id: 'b', client: 'claude' }),
      pull('2026-12-11T03:00:00Z', { item_id: 'a', client: 'claude' }),
      pull('2026-12-11T04:00:00Z', { item_type: 'system', item_id: 'c', client: '' }),
      pull('2026-12-11T05:00:00Z', { item_id: null, client: 'cursor' }),
    ];
    const a = creatorAnalytics(rows, { days: 1, now, top: 2 });
    expect(a.topItems).toEqual([
      { itemType: 'pattern', itemId: 'b', pulls: 2 },
      { itemType: 'pattern', itemId: 'a', pulls: 1 },
    ]);
    expect(a.clients).toEqual([
      { client: 'claude', pulls: 2 },
      { client: 'cursor', pulls: 2 },
      { client: 'unknown', pulls: 1 },
    ]);
  });

  it('computes source shares', () => {
    expect(sourceShares({ all: 0, copy: 0, mcp: 0, api: 0, export: 0, ai_app: 0 }).copy).toBe(0);
    expect(sourceShares({ all: 4, copy: 1, mcp: 3, api: 0, export: 0, ai_app: 0 }).mcp).toBe(0.75);
  });
});
