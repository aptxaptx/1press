'use client';

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import s from './Tabs.module.css';

/**
 * WAI-ARIA tabs with automatic activation and roving focus (arrows, Home, End). No dependencies,
 * so pages with tabs (pattern pages) stay inside the JavaScript budget. Same props and the same
 * data-state attributes the styles use as the earlier Radix version. Inactive panels stay in the
 * DOM empty and hidden, like Radix, so their content (and its state) mounts only when shown.
 */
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
  const id = useId();
  const [inner, setInner] = useState(defaultValue ?? tabs[0]?.value);
  const current = value ?? inner;
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const select = (v: string) => {
    if (value === undefined) setInner(v);
    onValueChange?.(v);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.findIndex((t) => t.value === current);
    const n = tabs.length;
    const next =
      e.key === 'ArrowRight'
        ? (i + 1) % n
        : e.key === 'ArrowLeft'
          ? (i - 1 + n) % n
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? n - 1
              : -1;
    if (next < 0) return;
    e.preventDefault();
    select(tabs[next]!.value);
    refs.current[next]?.focus();
  };
  const tid = (i: number) => `${id}-t${i}`;
  const pid = (i: number) => `${id}-p${i}`;
  return (
    <div className={s.root}>
      <div role="tablist" aria-label={label} className={s.list} onKeyDown={onKey}>
        {tabs.map((t, i) => {
          const on = t.value === current;
          return (
            <button
              key={t.value}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={tid(i)}
              aria-selected={on}
              aria-controls={pid(i)}
              tabIndex={on ? 0 : -1}
              data-state={on ? 'active' : 'inactive'}
              className={s.trigger}
              onClick={() => select(t.value)}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      {tabs.map((t, i) => (
        <div
          key={t.value}
          role="tabpanel"
          id={pid(i)}
          aria-labelledby={tid(i)}
          tabIndex={0}
          hidden={t.value !== current}
          data-state={t.value === current ? 'active' : 'inactive'}
          className={s.panel}
        >
          {t.value === current ? t.content : null}
        </div>
      ))}
    </div>
  );
}
