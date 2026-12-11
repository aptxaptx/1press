import { describe, expect, it } from 'vitest';
import {
  BADGES,
  dailyDrillIndex,
  dayNumber,
  displayStreak,
  earnedBadges,
  emptyProgress,
  mergeProgress,
  recordDrill,
  recordLesson,
  updateStreak,
  utcDay,
  type LocalProgress,
} from '../src/learn/streak';
import { DRILLS, findDrill, drillsForLesson } from '../src/learn/drills';

describe('updateStreak', () => {
  const s = (current: number, longest: number, lastDay: string | null) => ({
    current,
    longest,
    lastDay,
  });

  it('starts at 1', () => {
    expect(updateStreak(s(0, 0, null), '2026-03-01')).toEqual(s(1, 1, '2026-03-01'));
  });
  it('is unchanged on the same day', () => {
    const prev = s(3, 5, '2026-03-01');
    expect(updateStreak(prev, '2026-03-01')).toBe(prev);
  });
  it('adds one on the next day and grows longest', () => {
    expect(updateStreak(s(5, 5, '2026-03-01'), '2026-03-02')).toEqual(s(6, 6, '2026-03-02'));
    expect(updateStreak(s(2, 9, '2026-03-01'), '2026-03-02')).toEqual(s(3, 9, '2026-03-02'));
  });
  it('resets to 1 after a gap', () => {
    expect(updateStreak(s(8, 8, '2026-03-01'), '2026-03-03')).toEqual(s(1, 8, '2026-03-03'));
  });
  it('crosses month, leap day and year boundaries', () => {
    expect(updateStreak(s(1, 1, '2026-01-31'), '2026-02-01').current).toBe(2);
    expect(updateStreak(s(1, 1, '2028-02-28'), '2028-02-29').current).toBe(2);
    expect(updateStreak(s(1, 1, '2028-02-29'), '2028-03-01').current).toBe(2);
    expect(updateStreak(s(1, 1, '2026-02-28'), '2026-03-01').current).toBe(2);
    expect(updateStreak(s(4, 4, '2026-12-31'), '2027-01-01').current).toBe(5);
    expect(updateStreak(s(4, 4, '2026-12-30'), '2027-01-01').current).toBe(1);
  });
  it('ignores an earlier day and rejects invalid days', () => {
    const prev = s(3, 3, '2026-03-05');
    expect(updateStreak(prev, '2026-03-04')).toBe(prev);
    expect(() => updateStreak(prev, '2026-02-30')).toThrow(RangeError);
    expect(() => updateStreak(prev, '3/5/2026')).toThrow(RangeError);
  });
  it('shows 0 once a day is missed', () => {
    expect(displayStreak(s(4, 4, '2026-03-01'), '2026-03-02')).toBe(4);
    expect(displayStreak(s(4, 4, '2026-03-01'), '2026-03-03')).toBe(0);
    expect(displayStreak(s(0, 0, null), '2026-03-03')).toBe(0);
  });
  it('formats UTC days', () => {
    expect(utcDay(new Date('2026-03-01T23:59:59Z'))).toBe('2026-03-01');
    expect(dayNumber('1970-01-02')).toBe(1);
  });
});

describe('dailyDrillIndex', () => {
  it('is deterministic per day and in range', () => {
    expect(dailyDrillIndex('2026-03-01', 12)).toBe(dailyDrillIndex('2026-03-01', 12));
    for (let d = 1; d <= 28; d++) {
      const i = dailyDrillIndex(`2026-02-${String(d).padStart(2, '0')}`, DRILLS.length);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(DRILLS.length);
    }
  });
  it('cycles through every drill before repeating', () => {
    const seen = new Set<number>();
    for (let d = 0; d < 12; d++)
      seen.add(dailyDrillIndex(utcDay(new Date(Date.UTC(2026, 0, 1 + d))), 12));
    expect(seen.size).toBe(12);
  });
  it('rejects a bad count', () => {
    expect(() => dailyDrillIndex('2026-03-01', 0)).toThrow(RangeError);
  });
});

const catalog = [
  { key: 'foundations/a', track: 'foundations' },
  { key: 'foundations/b', track: 'foundations' },
  { key: 'history/c', track: 'history' },
];

describe('badges', () => {
  it('awards nothing to empty progress', () => {
    expect(earnedBadges(emptyProgress(), catalog)).toEqual([]);
  });
  it('awards first lesson, track complete and all-foundations', () => {
    let p = recordLesson(emptyProgress(), 'foundations/a', 100, '2026-03-01T10:00:00Z');
    expect(earnedBadges(p, catalog).map((b) => b.id)).toEqual(['first-lesson']);
    p = recordLesson(p, 'foundations/b', 50, '2026-03-02T10:00:00Z');
    expect(earnedBadges(p, catalog).map((b) => b.id)).toEqual([
      'first-lesson',
      'track-complete-foundations',
    ]);
    p = recordLesson(p, 'foundations/b', 100, '2026-03-03T10:00:00Z');
    expect(p.completed['foundations/b']).toEqual({
      completedAt: '2026-03-02T10:00:00Z',
      quizScore: 100,
    });
    expect(earnedBadges(p, catalog).map((b) => b.id)).toContain('all-foundations');
    expect(earnedBadges(p, catalog).map((b) => b.id)).not.toContain('track-complete-principles');
  });
  it('awards streak and drill badges', () => {
    const p: LocalProgress = {
      ...emptyProgress(),
      streak: { current: 2, longest: 30, lastDay: '2026-03-01' },
    };
    for (let i = 0; i < 50; i++) p.drills[`d${i}`] = { correct: true, day: '2026-03-01' };
    expect(earnedBadges(p, catalog).map((b) => b.id)).toEqual([
      'streak-7',
      'streak-30',
      'drills-50',
    ]);
  });
  it('has unique badge ids including one per track', () => {
    const ids = BADGES.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('track-complete-ai-era');
  });
});

describe('mergeProgress', () => {
  const local: LocalProgress = {
    completed: {
      'foundations/a': { completedAt: '2026-03-05T00:00:00Z', quizScore: 100 },
      'history/c': { completedAt: '2026-03-06T00:00:00Z', quizScore: 50 },
    },
    drills: { x: { correct: true, day: '2026-03-05' }, y: { correct: false, day: '2026-03-02' } },
    streak: { current: 3, longest: 3, lastDay: '2026-03-06' },
  };
  const remote: LocalProgress = {
    completed: {
      'foundations/a': { completedAt: '2026-03-01T00:00:00Z', quizScore: 50 },
      'foundations/b': { completedAt: '2026-03-02T00:00:00Z', quizScore: 100 },
    },
    drills: { y: { correct: true, day: '2026-03-04' }, z: { correct: true, day: '2026-03-01' } },
    streak: { current: 1, longest: 12, lastDay: '2026-03-04' },
  };

  it('unions lessons keeping the best score and earliest completion', () => {
    const m = mergeProgress(local, remote);
    expect(Object.keys(m.completed).sort()).toEqual([
      'foundations/a',
      'foundations/b',
      'history/c',
    ]);
    expect(m.completed['foundations/a']).toEqual({
      completedAt: '2026-03-01T00:00:00Z',
      quizScore: 100,
    });
  });
  it('unions drills keeping the first answer', () => {
    const m = mergeProgress(local, remote);
    expect(Object.keys(m.drills).sort()).toEqual(['x', 'y', 'z']);
    expect(m.drills.y).toEqual({ correct: false, day: '2026-03-02' });
  });
  it('takes current from the most recent side and the max longest', () => {
    expect(mergeProgress(local, remote).streak).toEqual({
      current: 3,
      longest: 12,
      lastDay: '2026-03-06',
    });
    expect(mergeProgress(remote, local).streak).toEqual({
      current: 3,
      longest: 12,
      lastDay: '2026-03-06',
    });
    expect(mergeProgress(emptyProgress(), remote).streak).toEqual(remote.streak);
    expect(mergeProgress(local, emptyProgress()).streak).toEqual(local.streak);
  });
  it('does not mutate inputs', () => {
    const before = JSON.stringify([local, remote]);
    mergeProgress(local, remote);
    expect(JSON.stringify([local, remote])).toBe(before);
  });
  it('records drills once and advances the streak', () => {
    let p = recordDrill(emptyProgress(), 'x', true, '2026-03-01');
    p = recordDrill(p, 'x', false, '2026-03-02');
    expect(p.drills.x).toEqual({ correct: true, day: '2026-03-01' });
    expect(p.streak).toEqual({ current: 2, longest: 2, lastDay: '2026-03-02' });
  });
});

function luminance(hex: string): number {
  const c = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
}
function ratio(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

describe('drills', () => {
  it('has about 12 drills with unique ids and valid shape', () => {
    expect(DRILLS.length).toBeGreaterThanOrEqual(12);
    const ids = DRILLS.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const d of DRILLS) {
      expect(['a', 'b']).toContain(d.better);
      expect(d.a.spec.kind, d.id).toBe(d.b.spec.kind);
      expect(d.why.length).toBeGreaterThan(20);
      expect(d.prompt.endsWith('?')).toBe(true);
    }
    expect(new Set(DRILLS.map((d) => d.a.spec.kind)).size).toBe(6);
    expect(findDrill(ids[0]!)).toBe(DRILLS[0]);
    expect(drillsForLesson('foundations/typography').length).toBeGreaterThan(0);
  });
  it('uses token-like values', () => {
    const json = JSON.stringify(DRILLS);
    for (const m of json.matchAll(
      /"(?:color|foreground|background|border|metaColor)":"([^"]*)"/g,
    )) {
      expect(m[1]).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
  it('color-pair drills favour the variant with AA contrast', () => {
    for (const d of DRILLS.filter((x) => x.a.spec.kind === 'color-pair')) {
      const [good, bad] = d.better === 'a' ? [d.a.spec, d.b.spec] : [d.b.spec, d.a.spec];
      if (good.kind !== 'color-pair' || bad.kind !== 'color-pair') throw new Error('kind');
      expect(ratio(good.foreground, good.background), d.id).toBeGreaterThanOrEqual(4.5);
      expect(ratio(bad.foreground, bad.background), d.id).toBeLessThan(4.5);
    }
  });
});
