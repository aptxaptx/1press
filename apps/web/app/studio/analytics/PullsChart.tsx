import { PULL_SOURCES, type DayPoint, type PullSource } from '@1press/community';
import k from '@/components/community/kit.module.css';
import s from './analytics.module.css';

export const SOURCE_LABEL: Record<PullSource, string> = {
  copy: 'Copy prompt',
  mcp: 'MCP',
  api: 'API',
  export: 'Export',
  ai_app: 'AI apps',
};

const W = 1100;
const H = 340;
const PAD = { top: 16, right: 8, bottom: 40, left: 48 };

function niceMax(n: number): number {
  if (n <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(n));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((m) => m * 4 >= n) ?? pow * 10;
  return step * 4;
}

const fmtDay = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

/**
 * Pulls per day stacked by source. Server-rendered SVG: one color per source in a fixed order
 * (validated for color vision deficiency in light and dark), a 2px surface gap between segments,
 * a native tooltip per segment, a legend, and the same numbers as a table.
 */
export function PullsChart({ series }: { series: DayPoint[] }) {
  const max = niceMax(Math.max(0, ...series.map((d) => d.total)));
  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const slot = iw / series.length;
  const bw = Math.max(2, Math.min(24, slot - 4));
  const y = (v: number) => (v / max) * ih;
  const ticks = [0, max / 4, max / 2, (3 * max) / 4, max];
  const labelEvery = Math.ceil(series.length / 6);

  return (
    <figure className={s.figure}>
      <ul className={s.legend} aria-label="Sources">
        {PULL_SOURCES.map((src) => (
          <li key={src}>
            <span className={s.key} data-source={src} aria-hidden="true" />
            {SOURCE_LABEL[src]}
          </li>
        ))}
      </ul>
      <div
        className={s.plot}
        tabIndex={0}
        role="region"
        aria-label="Pulls per day chart, scrolls sideways on small screens"
      >
        <svg
          className={s.chart}
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`Pulls per day by source, ${series.length} days. The table below has every value.`}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line
                className={s.grid}
                x1={PAD.left}
                x2={W - PAD.right}
                y1={PAD.top + ih - y(t)}
                y2={PAD.top + ih - y(t)}
              />
              <text
                className={s.axis}
                x={PAD.left - 10}
                y={PAD.top + ih - y(t) + 5}
                textAnchor="end"
              >
                {Number.isInteger(t) ? t : t.toFixed(1)}
              </text>
            </g>
          ))}
          {series.map((d, i) => {
            const x = PAD.left + i * slot + (slot - bw) / 2;
            let base = PAD.top + ih;
            return (
              <g key={d.date}>
                {PULL_SOURCES.filter((src) => d[src] > 0).map((src, j, arr) => {
                  const h = y(d[src]);
                  const top = base - h;
                  const gap = j < arr.length - 1 ? 2 : 0;
                  base = top;
                  return (
                    <rect
                      key={src}
                      className={s.bar}
                      data-source={src}
                      x={x}
                      y={top + gap}
                      width={bw}
                      height={Math.max(1, h - gap)}
                      rx={j === arr.length - 1 ? Math.min(4, bw / 2, (h - gap) / 2) : 0}
                    >
                      <title>{`${fmtDay(d.date)}: ${d[src]} ${SOURCE_LABEL[src]} of ${d.total}`}</title>
                    </rect>
                  );
                })}
                {i % labelEvery === 0 || i === series.length - 1 ? (
                  <text className={s.axis} x={x + bw / 2} y={H - 10} textAnchor="middle">
                    {fmtDay(d.date)}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
      </div>
      <details className={s.tableWrap}>
        <summary className={k.buttonGhost} style={{ display: 'inline-flex' }}>
          Show as a table
        </summary>
        <div className={s.scroll} tabIndex={0} role="region" aria-label="Pulls per day table">
          <table className={k.table}>
            <caption className={k.visuallyHidden}>Pulls per day by source</caption>
            <thead>
              <tr>
                <th scope="col">Day</th>
                {PULL_SOURCES.map((src) => (
                  <th key={src} scope="col">
                    {SOURCE_LABEL[src]}
                  </th>
                ))}
                <th scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              {series.map((d) => (
                <tr key={d.date}>
                  <th scope="row">{d.date}</th>
                  {PULL_SOURCES.map((src) => (
                    <td key={src}>{d[src]}</td>
                  ))}
                  <td>{d.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
