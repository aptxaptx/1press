/** Monthly benchmark report text (P3-06): plain words, numbers from the leaderboard only. */
import type { Leaderboard } from './stats';

const pct = (x: number) => `${Math.round(x * 100)}%`;

export function monthName(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function buildReport(
  month: string,
  lb: Leaderboard,
  opts: { isPilot: boolean; briefs: number },
): { title: string; summary: string; body: string } {
  const name = monthName(month);
  const pilot = opts.isPilot ? ' (curator pilot)' : '';
  const title = `1press benchmark, ${name}${pilot}`;
  if (!lb.overall) {
    return {
      title,
      summary: `No head-to-head votes were cast in ${name}, so there is no result this month.`,
      body: `Models built ${opts.briefs} screens with and without 1press. Not enough blind votes came in to compare them.`,
    };
  }
  const o = lb.overall;
  const summary = `With 1press, AI-built screens won ${pct(o.withWinRate)} of ${o.votes} blind head-to-head votes (95% interval ${pct(o.interval.low)} to ${pct(o.interval.high)}).`;
  const lines = [
    summary,
    '',
    `Each model built the same ${opts.briefs} screens twice: once from the brief alone and once with 1press context, the patterns and taste standard the 1press MCP returns. Voters saw two screens for the same brief with labels hidden and picked the better one.`,
    '',
    'Lift by model (with 1press against without, head to head):',
    ...lb.lift.map(
      (l) =>
        `- ${l.model}: won ${pct(l.withWinRate)} of ${l.votes} votes, ${l.liftPts >= 0 ? '+' : ''}${l.liftPts} points over an even split (interval ${pct(l.interval.low)} to ${pct(l.interval.high)}).`,
    ),
    '',
    'All conditions, ranked by the lower bound of the 95% Wilson interval:',
    ...lb.conditions.map(
      (c, i) =>
        `${i + 1}. ${c.label}: ${pct(c.winRate)} of ${c.comparisons} comparisons (${pct(c.interval.low)} to ${pct(c.interval.high)}).`,
    ),
    '',
    opts.isPilot
      ? 'This is a curator pilot run before public launch. Votes came from the 1press curators, not the public.'
      : 'Votes came from the public; one vote per person per pair. The raw data is free to download.',
  ];
  return { title, summary, body: lines.join('\n') };
}
