/** Two screens side by side with a small check: the blind vote, drawn as a navy and violet line sketch. */
export function PairIllustration({ size = 160 }: { size?: number }) {
  return (
    <svg width={size} height={(size * 3) / 4} viewBox="0 0 160 120" fill="none" aria-hidden>
      <g
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ color: 'var(--ink)' }}
      >
        <path d="M14 22c0-3 2-5 5-5h48c3 0 5 2 5 5v70c0 3-2 5-5 5H19c-3 0-5-2-5-5z" />
        <path d="M88 24c0-3 2-5 5-5h48c3 0 5 2 5 5v68c0 3-2 5-5 5H93c-3 0-5-2-5-5z" />
        <path d="M23 32h26M23 41h36M23 50h18" />
        <path d="M97 34h22M97 43h38M97 52h28" />
        <path d="M24 78h22" strokeWidth="6" />
      </g>
      <g stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M97 72c4 6 7 9 9 10 6-9 14-17 24-23" />
        <path d="M78 104c-6-3-10-2-14 1" />
      </g>
    </svg>
  );
}
