import type { ReactNode } from 'react';
import { EmptyState } from '@1press/ui';
import s from './kit.module.css';

/** Empty state with the shared press illustration. */
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className={s.empty}>
      <EmptyState size={112} />
      <p style={{ color: 'var(--ink)', fontWeight: 600 }}>{title}</p>
      {children}
    </div>
  );
}
