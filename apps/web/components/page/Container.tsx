import type { ReactNode } from 'react';
import s from './Container.module.css';

/** Page width wrapper: 1240px max with gutters. `wide` lets library grids run edge to edge. */
export function Container({
  children,
  wide = false,
  className,
}: {
  children: ReactNode;
  wide?: boolean;
  className?: string;
}) {
  return (
    <div className={[s.container, wide && s.wide, className].filter(Boolean).join(' ')}>
      {children}
    </div>
  );
}
