'use client';
/**
 * Before and after slider. A real range input drives it, so arrow keys, Page Up and Down, Home
 * and End all work and screen readers hear the value.
 */
import { useState } from 'react';
import styles from './BeforeAfter.module.css';

interface Props {
  before: string;
  after: string;
  beforeAlt: string;
  afterAlt: string;
}

export function BeforeAfter({ before, after, beforeAlt, afterAlt }: Props) {
  const [pos, setPos] = useState(50);
  return (
    <div className={styles.frame} style={{ ['--pos' as string]: `${pos}%` }}>
      <img src={after} alt={afterAlt} className={styles.img} width={1440} height={900} />
      <div className={styles.beforeLayer}>
        <img src={before} alt={beforeAlt} className={styles.img} width={1440} height={900} />
      </div>
      <span className={`${styles.tag} ${styles.tagBefore}`} aria-hidden="true">
        Before
      </span>
      <span className={`${styles.tag} ${styles.tagAfter}`} aria-hidden="true">
        After
      </span>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={pos}
        onChange={(e) => setPos(Number(e.currentTarget.value))}
        className={styles.range}
        aria-label="Compare before and after"
        aria-valuetext={`${pos}% before, ${100 - pos}% after`}
      />
      <span className={styles.divider} aria-hidden="true">
        <span className={styles.handle}>
          <svg viewBox="0 0 24 24">
            <path d="M9 7 L4 12 L9 17 M15 7 L20 12 L15 17" />
          </svg>
        </span>
      </span>
    </div>
  );
}
