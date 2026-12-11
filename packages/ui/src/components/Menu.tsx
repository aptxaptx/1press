'use client';

import * as M from '@radix-ui/react-dropdown-menu';
import type { ReactNode } from 'react';
import s from './Menu.module.css';

export type MenuItem = { label: string; onSelect?: () => void; href?: string; danger?: boolean };

export function Menu({
  trigger,
  items,
  align = 'end',
}: {
  trigger: ReactNode;
  items: MenuItem[];
  align?: 'start' | 'end';
}) {
  return (
    <M.Root>
      <M.Trigger asChild>{trigger}</M.Trigger>
      <M.Portal>
        <M.Content align={align} sideOffset={6} className={s.content}>
          {items.map((item) =>
            item.href ? (
              <M.Item
                key={item.label}
                asChild
                className={[s.item, item.danger && s.danger].filter(Boolean).join(' ')}
              >
                <a href={item.href}>{item.label}</a>
              </M.Item>
            ) : (
              <M.Item
                key={item.label}
                onSelect={item.onSelect}
                className={[s.item, item.danger && s.danger].filter(Boolean).join(' ')}
              >
                {item.label}
              </M.Item>
            ),
          )}
        </M.Content>
      </M.Portal>
    </M.Root>
  );
}
