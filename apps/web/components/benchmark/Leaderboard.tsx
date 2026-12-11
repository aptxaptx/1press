import type { Interval, Leaderboard as Board } from '@1press/taste/benchmark/stats';
import s from './benchmark.module.css';

const pct = (x: number) => `${Math.round(x * 100)}%`;

function IntervalBar({ rate, interval }: { rate: number; interval: Interval }) {
  return (
    <div
      className={s.bar}
      role="img"
      aria-label={`${pct(rate)}, 95% interval ${pct(interval.low)} to ${pct(interval.high)}`}
    >
      <span className={s.barMid} aria-hidden />
      <span
        className={s.barRange}
        style={{
          left: `${interval.low * 100}%`,
          width: `${(interval.high - interval.low) * 100}%`,
        }}
        aria-hidden
      />
      <span className={s.barPoint} style={{ left: `${rate * 100}%` }} aria-hidden />
    </div>
  );
}

export function Headline({ board, isPilot }: { board: Board; isPilot: boolean }) {
  if (!board.overall) return null;
  const o = board.overall;
  return (
    <div className={`${s.card} ${s.headline}`}>
      <div>
        <p className={s.bigNumber}>{pct(o.withWinRate)}</p>
        <p className={s.headlineText}>
          of blind head-to-head votes went to the screen built with 1press.
        </p>
        <p className={s.muted}>
          {o.votes} votes, 95% interval {pct(o.interval.low)} to {pct(o.interval.high)}. An even
          split would be 50%.
        </p>
      </div>
      {isPilot ? <span className={s.pill}>Curator pilot</span> : null}
    </div>
  );
}

export function LeaderboardTables({ board }: { board: Board }) {
  return (
    <>
      <div className={`${s.card} ${s.tableWrap}`}>
        <table className={s.table}>
          <caption className="visually-hidden">Win rate by model and condition</caption>
          <thead>
            <tr>
              <th scope="col">Rank</th>
              <th scope="col">Model</th>
              <th scope="col">Win rate</th>
              <th scope="col" className={s.num}>
                Interval
              </th>
              <th scope="col" className={s.num}>
                Comparisons
              </th>
            </tr>
          </thead>
          <tbody>
            {board.conditions.map((c, i) => (
              <tr key={c.label}>
                <td>{i + 1}</td>
                <td>
                  {c.model}
                  {c.with1press ? (
                    <span className={s.muted}> with 1press</span>
                  ) : (
                    <span className={s.muted}> alone</span>
                  )}
                </td>
                <td>
                  <IntervalBar rate={c.winRate} interval={c.interval} />
                </td>
                <td className={s.num}>
                  {pct(c.winRate)} ({pct(c.interval.low)} to {pct(c.interval.high)})
                </td>
                <td className={s.num}>{c.comparisons}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {board.lift.length ? (
        <div className={s.section}>
          <h2 className={s.h2}>Lift by model</h2>
          <div className={`${s.card} ${s.tableWrap}`}>
            <table className={s.table}>
              <caption className="visually-hidden">
                Head-to-head win rate with 1press against the same model alone
              </caption>
              <thead>
                <tr>
                  <th scope="col">Model</th>
                  <th scope="col">With 1press won</th>
                  <th scope="col" className={s.num}>
                    Lift
                  </th>
                  <th scope="col" className={s.num}>
                    Votes
                  </th>
                </tr>
              </thead>
              <tbody>
                {board.lift.map((l) => (
                  <tr key={l.model}>
                    <td>{l.model}</td>
                    <td>
                      <IntervalBar rate={l.withWinRate} interval={l.interval} />
                    </td>
                    <td className={s.num}>
                      {l.liftPts >= 0 ? '+' : ''}
                      {l.liftPts} pts
                    </td>
                    <td className={s.num}>{l.votes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </>
  );
}
