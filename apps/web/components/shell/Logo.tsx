import s from './Logo.module.css';

/** Wordmark: a small press glyph plus "1press" in the headline serif. */
export function Logo() {
  return (
    <span className={s.logo}>
      <svg
        viewBox="0 0 28 28"
        className={s.mark}
        aria-hidden="true"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M6 5.5h16" stroke="var(--ink)" strokeWidth="2.2" />
        <path d="M14 5.5v4" stroke="var(--ink)" strokeWidth="2.2" />
        <rect x="7" y="9.5" width="14" height="9" rx="2" stroke="var(--ink)" strokeWidth="2.2" />
        <path d="M4 23h20" stroke="var(--accent)" strokeWidth="2.6" />
      </svg>
      <span className={s.word}>1press</span>
    </span>
  );
}
