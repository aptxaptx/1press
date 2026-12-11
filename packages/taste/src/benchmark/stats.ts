/**
 * Leaderboard statistics (P3-05). Everything is computed from raw runs and votes, so anyone can
 * reproduce the published numbers from the downloadable data.
 */

export interface RunRef {
  id: string;
  model: string;
  with1press: boolean;
  briefSlug: string;
}

export interface VoteRef {
  runA: string;
  runB: string;
  choice: string;
}

export interface Interval {
  low: number;
  high: number;
}

/** Wilson score interval for a binomial proportion (95% by default). */
export function wilson(wins: number, n: number, z = 1.959964): Interval {
  if (n <= 0) return { low: 0, high: 1 };
  const p = wins / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return { low: Math.max(0, center - half), high: Math.min(1, center + half) };
}

export interface ConditionRow {
  /** "<model>" plus " + 1press" when with1press. */
  label: string;
  model: string;
  with1press: boolean;
  wins: number;
  comparisons: number;
  winRate: number;
  interval: Interval;
}

export interface LiftRow {
  model: string;
  /** Head-to-head votes between the model with and without 1press on the same brief. */
  votes: number;
  /** Share of those votes won by the with-1press version. */
  withWinRate: number;
  interval: Interval;
  /** withWinRate minus 0.5, in percentage points (positive means 1press helped). */
  liftPts: number;
}

export interface Leaderboard {
  conditions: ConditionRow[];
  lift: LiftRow[];
  totalVotes: number;
  /** With-1press head-to-head win rate across all models: the "Benchmark lift" metric (section 2). */
  overall: { votes: number; withWinRate: number; interval: Interval } | null;
}

const label = (model: string, w: boolean) => (w ? `${model} + 1press` : model);
const round4 = (x: number) => Math.round(x * 10000) / 10000;

export function leaderboard(runs: RunRef[], votes: VoteRef[]): Leaderboard {
  const byId = new Map(runs.map((r) => [r.id, r]));
  const cond = new Map<string, ConditionRow>();
  const lift = new Map<string, { wins: number; n: number }>();
  let total = 0;
  const touch = (r: RunRef) => {
    const key = label(r.model, r.with1press);
    let row = cond.get(key);
    if (!row) {
      row = {
        label: key,
        model: r.model,
        with1press: r.with1press,
        wins: 0,
        comparisons: 0,
        winRate: 0,
        interval: { low: 0, high: 1 },
      };
      cond.set(key, row);
    }
    return row;
  };
  for (const v of votes) {
    const a = byId.get(v.runA);
    const b = byId.get(v.runB);
    if (!a || !b || a.id === b.id || (v.choice !== a.id && v.choice !== b.id)) continue;
    total++;
    const winner = v.choice === a.id ? a : b;
    const loser = winner === a ? b : a;
    touch(winner).wins++;
    touch(winner).comparisons++;
    touch(loser).comparisons++;
    if (a.model === b.model && a.with1press !== b.with1press) {
      const l = lift.get(a.model) ?? { wins: 0, n: 0 };
      l.n++;
      if (winner.with1press) l.wins++;
      lift.set(a.model, l);
    }
  }
  const conditions = [...cond.values()]
    .map((r) => ({
      ...r,
      winRate: round4(r.comparisons ? r.wins / r.comparisons : 0),
      interval: wilson(r.wins, r.comparisons),
    }))
    .sort(
      (x, y) =>
        y.interval.low - x.interval.low || y.winRate - x.winRate || x.label.localeCompare(y.label),
    );
  const liftRows = [...lift.entries()]
    .map(([model, l]) => {
      const rate = l.wins / l.n;
      return {
        model,
        votes: l.n,
        withWinRate: round4(rate),
        interval: wilson(l.wins, l.n),
        liftPts: Math.round((rate - 0.5) * 1000) / 10,
      };
    })
    .sort((x, y) => y.liftPts - x.liftPts || x.model.localeCompare(y.model));
  const allWins = [...lift.values()].reduce((s, l) => s + l.wins, 0);
  const allN = [...lift.values()].reduce((s, l) => s + l.n, 0);
  return {
    conditions,
    lift: liftRows,
    totalVotes: total,
    overall: allN
      ? { votes: allN, withWinRate: round4(allWins / allN), interval: wilson(allWins, allN) }
      : null,
  };
}

/** Raw data as CSV for the public download. Model identities are included only for closed months. */
export function votesCsv(runs: RunRef[], votes: (VoteRef & { createdAt: string })[]): string {
  const byId = new Map(runs.map((r) => [r.id, r]));
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const lines = ['created_at,brief,a_model,a_with_1press,b_model,b_with_1press,winner'];
  for (const v of votes) {
    const a = byId.get(v.runA);
    const b = byId.get(v.runB);
    if (!a || !b || a.id === b.id || (v.choice !== a.id && v.choice !== b.id)) continue;
    lines.push(
      [
        v.createdAt,
        a.briefSlug,
        a.model,
        String(a.with1press),
        b.model,
        String(b.with1press),
        v.choice === a.id ? 'a' : 'b',
      ]
        .map(esc)
        .join(','),
    );
  }
  return lines.join('\n') + '\n';
}

/** Parse votesCsv back into runs and votes, so tests (and readers) can recompute the leaderboard. */
export function parseVotesCsv(csv: string): { runs: RunRef[]; votes: VoteRef[] } {
  const runs = new Map<string, RunRef>();
  const votes: VoteRef[] = [];
  const ref = (model: string, w: string, brief: string) => {
    const id = `${brief}|${model}|${w}`;
    if (!runs.has(id)) runs.set(id, { id, model, with1press: w === 'true', briefSlug: brief });
    return id;
  };
  for (const line of csv.trim().split('\n').slice(1)) {
    const cells =
      line
        .match(/("([^"]|"")*"|[^,]*)(,|$)/g)
        ?.map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"')) ?? [];
    const [, brief, am, aw, bm, bw, winner] = cells as string[];
    if (!brief || !am || !bm) continue;
    const a = ref(am, aw!, brief);
    const b = ref(bm, bw!, brief);
    votes.push({ runA: a, runB: b, choice: winner === 'a' ? a : b });
  }
  return { runs: [...runs.values()], votes };
}
