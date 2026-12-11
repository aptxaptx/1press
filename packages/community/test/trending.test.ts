import { describe, expect, it } from 'vitest';
import { decayWeight, eventWeight, rankTrending, trendingScore } from '../src/trending';

const now = new Date('2026-12-11T12:00:00Z');
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);

describe('trending decay', () => {
  it('halves every 48 hours and stops after 7 days', () => {
    expect(decayWeight(0)).toBe(1);
    expect(decayWeight(48)).toBeCloseTo(0.5, 10);
    expect(decayWeight(96)).toBeCloseTo(0.25, 10);
    expect(decayWeight(167.9)).toBeGreaterThan(0);
    expect(decayWeight(168)).toBe(0);
    expect(decayWeight(-5)).toBe(1);
    expect(decayWeight(Number.NaN)).toBe(0);
  });

  it('weights saves over votes over pulls; downvotes subtract', () => {
    expect(eventWeight({ kind: 'pull', at: now })).toBe(1);
    expect(eventWeight({ kind: 'save', at: now })).toBe(2);
    expect(eventWeight({ kind: 'vote', at: now, value: 1 })).toBe(1.5);
    expect(eventWeight({ kind: 'vote', at: now, value: -1 })).toBe(-1.5);
  });

  it('scores and ranks: fresh activity beats older, larger activity', () => {
    const fresh = [
      { kind: 'pull' as const, at: hoursAgo(1) },
      { kind: 'save' as const, at: hoursAgo(2) },
    ];
    const old = Array.from({ length: 5 }, () => ({ kind: 'pull' as const, at: hoursAgo(150) }));
    expect(trendingScore(fresh, now)).toBeCloseTo(
      Math.pow(0.5, 1 / 48) + 2 * Math.pow(0.5, 2 / 48),
      10,
    );
    const ranked = rankTrending(
      [
        { key: 'old', events: old },
        { key: 'fresh', events: fresh },
        { key: 'gone', events: [{ kind: 'save', at: hoursAgo(200) }] },
      ],
      now,
    );
    expect(ranked.map((r) => r.key)).toEqual(['fresh', 'old']);
  });
});
