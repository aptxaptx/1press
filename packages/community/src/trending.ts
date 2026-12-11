/**
 * Trending (CLAUDE.md section 18, P9-02). Mirrors the trending_items view: events from the last
 * 7 days, weighted by kind and decayed exponentially with a 48-hour half-life.
 */

export const TRENDING_WINDOW_HOURS = 7 * 24;
export const TRENDING_HALF_LIFE_HOURS = 48;
/** A save is a stronger signal than a pull; a vote sits between (a downvote subtracts). */
export const TRENDING_WEIGHTS = { pull: 1, save: 2, vote: 1.5 } as const;

export type TrendingEventKind = keyof typeof TRENDING_WEIGHTS;

export interface TrendingEvent {
  kind: TrendingEventKind;
  at: string | Date;
  /** Vote value, 1 or -1. Ignored for pulls and saves. */
  value?: number;
}

/** 0.5 ^ (age / half-life). Future timestamps count as now; outside the window counts 0. */
export function decayWeight(ageHours: number): number {
  if (!Number.isFinite(ageHours) || ageHours >= TRENDING_WINDOW_HOURS) return 0;
  return Math.pow(0.5, Math.max(ageHours, 0) / TRENDING_HALF_LIFE_HOURS);
}

export function eventWeight(e: TrendingEvent): number {
  return e.kind === 'vote' ? TRENDING_WEIGHTS.vote * (e.value ?? 1) : TRENDING_WEIGHTS[e.kind];
}

/** Trending score of one item from its events. */
export function trendingScore(events: readonly TrendingEvent[], now: Date = new Date()): number {
  const t = now.getTime();
  let score = 0;
  for (const e of events) {
    const age = (t - new Date(e.at).getTime()) / 3_600_000;
    score += eventWeight(e) * decayWeight(age);
  }
  return score;
}

export interface TrendingItemEvents<K> {
  key: K;
  events: readonly TrendingEvent[];
}

/** Items ranked by score, highest first; items with no score in the window are dropped. */
export function rankTrending<K>(
  items: readonly TrendingItemEvents<K>[],
  now: Date = new Date(),
): { key: K; score: number }[] {
  return items
    .map((i) => ({ key: i.key, score: trendingScore(i.events, now) }))
    .filter((i) => i.score !== 0)
    .sort((a, b) => b.score - a.score);
}
