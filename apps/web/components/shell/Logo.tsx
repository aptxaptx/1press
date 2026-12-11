import s from './Logo.module.css';

/** Wordmark: a solid ink tile with a press plate, plus "1press" in the UI sans. */
export function Logo() {
  return (
    <span className={s.logo}>
      <svg viewBox="0 0 24 24" className={s.mark} aria-hidden="true">
        <rect width="24" height="24" rx="7" fill="var(--ink)" />
        <path
          d="M7 7.5h10M12 7.5v3M8.5 10.5h7v4.5h-7zM6.5 17.5h11"
          fill="none"
          stroke="var(--canvas)"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className={s.word}>1press</span>
    </span>
  );
}
