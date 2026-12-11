import { BRIEFS } from '@1press/taste/benchmark/briefs';
import s from './benchmark.module.css';

export function Methodology() {
  return (
    <ol className={s.steps}>
      <li>
        <strong>Same twenty briefs</strong>
        Every model builds the same screens from plain briefs with fixed content. No style hints.
      </li>
      <li>
        <strong>With and without 1press</strong>
        Each brief is built twice: once from the brief alone, once with what the 1press MCP returns.
      </li>
      <li>
        <strong>Blind votes</strong>
        Voters see two screens for the same brief, labels hidden, and pick the better one. One vote
        per pair.
      </li>
      <li>
        <strong>Open numbers</strong>
        Win rates use 95% Wilson intervals. The raw votes are free to download for every closed
        month.
      </li>
    </ol>
  );
}

export function BriefList() {
  return (
    <ul className={s.briefs}>
      {BRIEFS.map((b) => (
        <li key={b.slug}>
          <details className={s.brief}>
            <summary>
              <span>{b.title}</span>
              <span className={s.muted}>{b.platform === 'mobile' ? 'Mobile' : 'Web'}</span>
            </summary>
            <div className={s.briefBody}>
              <p>{b.job}</p>
              <ul>
                {b.content.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
}
