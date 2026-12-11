'use client';

import * as T from '@radix-ui/react-tooltip';
import type { ReactNode } from 'react';
import s from './Tooltip.module.css';

export function TooltipProvider({ children }: { children: ReactNode }) {
  return <T.Provider delayDuration={300}>{children}</T.Provider>;
}

export function Tooltip({
  content,
  children,
  side = 'top',
}: {
  content: ReactNode;
  children: ReactNode;
  side?: 'top' | 'bottom' | 'left' | 'right';
}) {
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content side={side} sideOffset={6} className={s.content}>
          {content}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
