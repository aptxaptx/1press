import type { HTMLAttributes, ReactNode } from 'react';
import s from './Card.module.css';

export function Card({
  children,
  className,
  padded = true,
  interactive = false,
  as: Tag = 'div',
  ...rest
}: {
  children: ReactNode;
  padded?: boolean;
  interactive?: boolean;
  as?: 'div' | 'article' | 'section' | 'li';
} & HTMLAttributes<HTMLElement>) {
  return (
    <Tag
      className={[s.card, padded && s.padded, interactive && s.interactive, className]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {children}
    </Tag>
  );
}
