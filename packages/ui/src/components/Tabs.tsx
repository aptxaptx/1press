'use client';

import * as T from '@radix-ui/react-tabs';
import type { ReactNode } from 'react';
import s from './Tabs.module.css';

export function Tabs({
  label,
  tabs,
  defaultValue,
  value,
  onValueChange,
}: {
  label: string;
  tabs: { value: string; label: ReactNode; content: ReactNode }[];
  defaultValue?: string;
  value?: string;
  onValueChange?: (v: string) => void;
}) {
  return (
    <T.Root
      className={s.root}
      defaultValue={defaultValue ?? tabs[0]?.value}
      value={value}
      onValueChange={onValueChange}
    >
      <T.List className={s.list} aria-label={label}>
        {tabs.map((t) => (
          <T.Trigger key={t.value} value={t.value} className={s.trigger}>
            {t.label}
          </T.Trigger>
        ))}
      </T.List>
      {tabs.map((t) => (
        <T.Content key={t.value} value={t.value} className={s.panel}>
          {t.content}
        </T.Content>
      ))}
    </T.Root>
  );
}
