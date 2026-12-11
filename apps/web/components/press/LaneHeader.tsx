/**
 * Minimal header for press routes until main's global nav (P1-05) lands; then delete it and the
 * import in each press page.
 */
import styles from './LaneHeader.module.css';

export function LaneHeader({ current }: { current?: 'press' }) {
  return (
    <header className={styles.header}>
      <a href="/" className={styles.mark}>
        1press
      </a>
      <a
        href="/press"
        className={styles.press}
        aria-current={current === 'press' ? 'page' : undefined}
      >
        Press my app
      </a>
    </header>
  );
}
