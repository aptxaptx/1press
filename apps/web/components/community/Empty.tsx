import type { ReactNode } from 'react';
import s from './kit.module.css';

/** Empty state. Swap the mark for main's press illustration (P1-06) once it lands. */
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className={s.empty}>
      <svg width="64" height="48" viewBox="0 0 64 48" fill="none" aria-hidden="true">
        <rect x="6" y="14" width="52" height="26" rx="6" stroke="currentColor" strokeWidth="2" />
        <circle cx="20" cy="10" r="6" stroke="var(--accent)" strokeWidth="2" />
        <path d="M26 10h26" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M16 27h32" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <p style={{ color: 'var(--ink)', fontWeight: 600 }}>{title}</p>
      {children}
    </div>
  );
}
