import type { ReactNode } from 'react';
import s from './StatePanel.module.css';

/** Centered illustration + headline + text + actions. Used for 404, errors and empty states. */
export function StatePanel({
  art,
  title,
  children,
  actions,
  as: H = 'h1',
}: {
  art: ReactNode;
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
  as?: 'h1' | 'h2';
}) {
  return (
    <section className={s.panel}>
      <div className={s.art}>{art}</div>
      <H className={s.title}>{title}</H>
      {children ? <div className={s.body}>{children}</div> : null}
      {actions ? <div className={s.actions}>{actions}</div> : null}
    </section>
  );
}
