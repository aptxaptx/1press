import type { AnchorHTMLAttributes, HTMLAttributes, ReactNode } from 'react';
import s from './Tag.module.css';

type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

export function Tag({
  tone = 'neutral',
  children,
  className,
  ...rest
}: { tone?: Tone; children: ReactNode } & HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={[s.tag, s[tone], className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </span>
  );
}

/** A tag that links to a filter or hub. Keeps a 44px hit area. */
export function TagLink({
  tone = 'neutral',
  children,
  className,
  ...rest
}: { tone?: Tone; children: ReactNode } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a className={[s.tag, s.link, s[tone], className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </a>
  );
}
