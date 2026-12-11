import type { Mark } from '@1press/taste/sample';
import styles from './Marks.module.css';

const SEVERITY = { high: 'High', medium: 'Medium', low: 'Low' } as const;

export function Marks({ marks }: { marks: Mark[] }) {
  if (!marks.length)
    return <p className={styles.none}>No marks. This page already meets the taste standard.</p>;
  return (
    <ol className={styles.list}>
      {marks.slice(0, 5).map((m, i) => (
        <li key={`${m.rule}-${i}`} className={styles.mark}>
          <span className={styles.index} aria-hidden="true">
            {i + 1}
          </span>
          <div className={styles.body}>
            <div className={styles.head}>
              <h3 className={styles.title}>{m.title}</h3>
              <span className={styles.severity} data-severity={m.severity}>
                <span className={styles.srOnly}>Severity: </span>
                {SEVERITY[m.severity] ?? m.severity}
              </span>
            </div>
            <p className={styles.detail}>{m.detail}</p>
            <p className={styles.fix}>
              <strong>Fix.</strong> {m.fix}
            </p>
            {m.learn ? (
              <a className={styles.learn} href={`/learn/${m.learn}`}>
                Why this matters<span className={styles.srOnly}>: {m.title}</span>
              </a>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
