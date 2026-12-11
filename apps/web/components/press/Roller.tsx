/**
 * The press roller: an original hand-drawn line illustration in navy and violet. While a press
 * runs, the roller sweeps across the page and leaves the reprint behind it. With reduced motion,
 * or when idle, it rests mid-page.
 */
import { useId } from 'react';
import styles from './Roller.module.css';

export function Roller({ working = false, label }: { working?: boolean; label?: string }) {
  const clip = `page-${useId().replace(/:/g, '')}`;
  const page =
    'M41 27 C 90 25, 180 26, 279 25 C 280 70, 281 130, 280 176 C 200 177, 110 178, 40 177 C 39 130, 40 70, 41 27 Z';
  return (
    <svg
      className={`${styles.svg} ${working ? styles.working : ''}`}
      viewBox="0 0 320 210"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <clipPath id={clip}>
          <path d={page} />
        </clipPath>
      </defs>
      <path d={page} className={styles.paper} />
      <g clipPath={`url(#${clip})`}>
        {/* The reprint: what the roller leaves behind. */}
        <g className={styles.printed}>
          <path d="M62 50 C 80 49, 96 50, 112 50" className={styles.accentLine} />
          <path d="M62 70 C 110 68, 160 70, 206 69" className={styles.inkThick} />
          <path d="M62 84 C 100 83, 140 84, 170 84" className={styles.inkThick} />
          <path d="M62 102 C 100 101, 150 102, 196 101" className={styles.inkThin} />
          <path d="M62 112 C 90 111, 130 112, 160 112" className={styles.inkThin} />
          <rect x="62" y="126" width="54" height="16" rx="8" className={styles.pill} />
          <path d="M126 134 C 140 133, 152 134, 164 134" className={styles.inkThin} />
          <path d="M214 50 C 236 49, 250 50, 258 50" className={styles.inkThin} />
          <path
            d="M212 92 C 226 91, 244 91, 258 92 C 259 108, 259 128, 258 146 C 242 147, 226 147, 212 146 C 211 128, 211 108, 212 92 Z"
            className={styles.card}
          />
          <path d="M62 160 C 120 159, 200 160, 258 159" className={styles.rule} />
        </g>
        {/* The page before: generic, grey, crowded. Slides off with the roller. */}
        <g className={styles.sweep}>
          <rect x="0" y="0" width="300" height="210" className={styles.cover} />
          <path d="M14 46 C 60 47, 120 45, 200 47" className={styles.ghost} />
          <path d="M14 58 C 70 59, 110 57, 160 58" className={styles.ghost} />
          <path d="M14 74 C 60 75, 150 73, 220 75" className={styles.ghost} />
          <path d="M14 88 C 80 89, 120 87, 190 88" className={styles.ghost} />
          <path d="M14 104 C 60 105, 140 103, 210 105" className={styles.ghost} />
          <path d="M14 118 C 70 119, 100 117, 150 118" className={styles.ghost} />
          <path d="M14 134 C 60 135, 150 133, 230 135" className={styles.ghost} />
          <path d="M14 150 C 80 151, 120 149, 180 150" className={styles.ghost} />
        </g>
      </g>
      <path d={page} className={styles.frame} />
      {/* The roller and its handle. */}
      <g className={`${styles.sweep} ${styles.roller}`}>
        <path
          d="M-9 18 C -10 70, -10 140, -9 186 C -3 189, 3 189, 9 186 C 10 140, 10 70, 9 18 C 3 15, -3 15, -9 18 Z"
          className={styles.drum}
        />
        <path d="M-3 30 C -4 80, -4 130, -3 172" className={styles.shine} />
        <path d="M0 16 C 1 10, 2 6, 6 2 C 14 -4, 22 -2, 30 -10" className={styles.handle} />
        <path d="M27 -8 C 33 -16, 40 -22, 46 -26" className={styles.grip} />
      </g>
    </svg>
  );
}
