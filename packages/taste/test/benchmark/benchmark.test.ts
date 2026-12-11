import { describe, expect, it } from 'vitest';
import { BRIEFS, briefPrompt, getBrief } from '../../src/benchmark/briefs';
import {
  leaderboard,
  parseVotesCsv,
  votesCsv,
  wilson,
  type RunRef,
  type VoteRef,
} from '../../src/benchmark/stats';
import { monthBounds, monthKey, nextAction, previousMonth } from '../../src/benchmark/schedule';

describe('briefs', () => {
  it('has twenty briefs with unique slugs and screen types from the taxonomy shape', () => {
    expect(BRIEFS).toHaveLength(20);
    expect(new Set(BRIEFS.map((b) => b.slug)).size).toBe(20);
    for (const b of BRIEFS) {
      expect(b.slug).toMatch(/^[a-z0-9-]+$/);
      expect(b.screenType).toMatch(/^[a-z0-9-]+$/);
      expect(b.content.length).toBeGreaterThanOrEqual(3);
    }
    expect(BRIEFS.filter((b) => b.platform === 'mobile').length).toBeGreaterThanOrEqual(3);
  });

  it('is neutral: no style words, brands, hype or emoji', () => {
    const banned =
      /\b(dark|minimal|minimalist|gradient|glass|neon|brutalist|retro|playful|elegant|modern|sleek|linear\.app|stripe|vercel|apple|material|tailwind|shadcn|revolutionary|stunning|seamless|world-class|beautiful)\b|\p{Extended_Pictographic}/iu;
    for (const b of BRIEFS) {
      const text = [b.title, b.job, ...b.content].join(' ');
      expect(text, b.slug).not.toMatch(banned);
    }
  });

  it('builds the same prompt for every model, adding only the context block', () => {
    const b = getBrief('pricing')!;
    const without = briefPrompt(b);
    const withCtx = briefPrompt(b, 'Tokens: accent #5b45e0');
    expect(
      withCtx.startsWith(
        without.replace('\n\nReturn only the HTML.', '').split('\nReturn only')[0]!,
      ),
    ).toBe(true);
    expect(withCtx).toContain('Design reference from 1press');
    expect(without).not.toContain('1press');
    for (const c of b.content) expect(without).toContain(c);
  });
});

describe('wilson', () => {
  it('matches known values', () => {
    const i = wilson(50, 100);
    expect(i.low).toBeCloseTo(0.4038, 3);
    expect(i.high).toBeCloseTo(0.5962, 3);
    expect(wilson(0, 0)).toEqual({ low: 0, high: 1 });
    expect(wilson(10, 10).high).toBeCloseTo(1, 9);
    expect(wilson(0, 10).low).toBe(0);
  });
});

describe('leaderboard', () => {
  const runs: RunRef[] = [
    { id: 'cw', model: 'claude', with1press: true, briefSlug: 'pricing' },
    { id: 'cn', model: 'claude', with1press: false, briefSlug: 'pricing' },
    { id: 'gw', model: 'gpt', with1press: true, briefSlug: 'pricing' },
    { id: 'gn', model: 'gpt', with1press: false, briefSlug: 'pricing' },
  ];
  const votes: VoteRef[] = [
    { runA: 'cw', runB: 'cn', choice: 'cw' },
    { runA: 'cn', runB: 'cw', choice: 'cw' },
    { runA: 'cw', runB: 'cn', choice: 'cn' },
    { runA: 'gw', runB: 'gn', choice: 'gw' },
    { runA: 'cw', runB: 'gw', choice: 'gw' },
    { runA: 'cw', runB: 'nope', choice: 'cw' },
    { runA: 'cw', runB: 'gn', choice: 'xx' },
  ];

  it('counts wins and comparisons per condition and ignores bad votes', () => {
    const lb = leaderboard(runs, votes);
    expect(lb.totalVotes).toBe(5);
    const cw = lb.conditions.find((c) => c.label === 'claude + 1press')!;
    expect(cw).toMatchObject({ wins: 2, comparisons: 4, winRate: 0.5 });
    expect(lb.conditions.find((c) => c.label === 'gpt + 1press')).toMatchObject({
      wins: 2,
      comparisons: 2,
    });
  });

  it('computes head-to-head lift per model and overall', () => {
    const lb = leaderboard(runs, votes);
    const claude = lb.lift.find((l) => l.model === 'claude')!;
    expect(claude.votes).toBe(3);
    expect(claude.withWinRate).toBeCloseTo(0.6667, 3);
    expect(claude.liftPts).toBeCloseTo(16.7, 1);
    expect(lb.overall).toMatchObject({ votes: 4, withWinRate: 0.75 });
  });

  it('is reproducible from the raw CSV download', () => {
    const csv = votesCsv(
      runs,
      votes.map((v) => ({ ...v, createdAt: '2026-12-01T00:00:00Z' })),
    );
    const parsed = parseVotesCsv(csv);
    const a = leaderboard(runs, votes);
    const b = leaderboard(parsed.runs, parsed.votes);
    expect(b.totalVotes).toBe(a.totalVotes);
    expect(b.conditions.map((c) => [c.label, c.wins, c.comparisons])).toEqual(
      a.conditions.map((c) => [c.label, c.wins, c.comparisons]),
    );
    expect(b.lift).toEqual(a.lift);
  });

  it('handles no votes', () => {
    expect(leaderboard(runs, [])).toMatchObject({
      totalVotes: 0,
      overall: null,
      conditions: [],
      lift: [],
    });
  });
});

describe('schedule', () => {
  it('computes month keys and bounds in UTC', () => {
    expect(monthKey(new Date('2026-12-31T23:59:59Z'))).toBe('2026-12');
    expect(previousMonth('2027-01')).toBe('2026-12');
    expect(monthBounds('2026-12')).toEqual({
      start: new Date('2026-12-01T00:00:00Z'),
      end: new Date('2027-01-01T00:00:00Z'),
    });
  });

  it('starts, opens voting, closes the previous month, then idles', () => {
    const now = new Date('2026-12-03T10:00:00Z');
    expect(nextAction(now, {}, false)).toEqual({ kind: 'start-run', month: '2026-12' });
    expect(nextAction(now, { '2026-12': 'running' }, false)).toEqual({
      kind: 'start-run',
      month: '2026-12',
    });
    expect(nextAction(now, { '2026-12': 'running' }, true)).toEqual({
      kind: 'open-voting',
      month: '2026-12',
    });
    expect(nextAction(now, { '2026-12': 'voting' }, true)).toEqual({ kind: 'none' });
    expect(nextAction(new Date('2027-01-01T00:07:00Z'), { '2026-12': 'voting' }, false)).toEqual({
      kind: 'close-and-report',
      month: '2026-12',
    });
    expect(nextAction(new Date('2027-01-01T01:07:00Z'), { '2026-12': 'closed' }, false)).toEqual({
      kind: 'start-run',
      month: '2027-01',
    });
  });
});

describe('report', () => {
  it('writes a plain summary from the numbers and labels pilots', async () => {
    const { buildReport, monthName } = await import('../../src/benchmark/report');
    const runs: RunRef[] = [
      { id: 'w', model: 'Claude Opus 5.5', with1press: true, briefSlug: 'pricing' },
      { id: 'n', model: 'Claude Opus 5.5', with1press: false, briefSlug: 'pricing' },
    ];
    const votes: VoteRef[] = [
      { runA: 'w', runB: 'n', choice: 'w' },
      { runA: 'n', runB: 'w', choice: 'w' },
      { runA: 'w', runB: 'n', choice: 'n' },
      { runA: 'w', runB: 'n', choice: 'w' },
    ];
    const r = buildReport('2026-12', leaderboard(runs, votes), { isPilot: true, briefs: 20 });
    expect(monthName('2026-12')).toBe('December 2026');
    expect(r.title).toBe('1press benchmark, December 2026 (curator pilot)');
    expect(r.summary).toContain('won 75% of 4 blind head-to-head votes');
    expect(r.body).toContain('curator pilot');
    expect(r.body).not.toMatch(/\p{Extended_Pictographic}|amazing|incredible/iu);
    expect(
      buildReport('2026-12', leaderboard(runs, []), { isPilot: false, briefs: 20 }).summary,
    ).toMatch(/No head-to-head votes/);
  });
});
