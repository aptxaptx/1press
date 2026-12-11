'use client';

import * as D from '@radix-ui/react-dialog';
import type { ReactNode } from 'react';
import s from './Dialog.module.css';

export function Dialog({
  trigger,
  title,
  description,
  children,
  open,
  onOpenChange,
  variant = 'center',
}: {
  trigger?: ReactNode;
  title: string;
  description?: string;
  children: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** center: modal card. sheet: full-height panel from the right (mobile menu). */
  variant?: 'center' | 'sheet';
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      {trigger ? <D.Trigger asChild>{trigger}</D.Trigger> : null}
      <D.Portal>
        <D.Overlay className={s.overlay} />
        <D.Content
          className={[s.content, s[variant]].join(' ')}
          aria-describedby={description ? undefined : undefined}
        >
          <div className={s.head}>
            <D.Title className={s.title}>{title}</D.Title>
            <D.Close className={s.close} aria-label="Close">
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path
                  d="M5 5l10 10M15 5 5 15"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
            </D.Close>
          </div>
          {description ? (
            <D.Description className={s.description}>{description}</D.Description>
          ) : (
            <D.Description className="visually-hidden">{title}</D.Description>
          )}
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

export const DialogClose = D.Close;
