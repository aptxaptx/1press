'use client';

import s from './frame.module.css';

/** Two-button light and dark switch. */
export function ModeToggle({
  mode,
  onChange,
}: {
  mode: 'light' | 'dark';
  onChange: (m: 'light' | 'dark') => void;
}) {
  return (
    <div className={s.toggle} role="group" aria-label="Preview mode">
      {(['light', 'dark'] as const).map((m) => (
        <button
          key={m}
          type="button"
          className={s.toggleButton}
          aria-pressed={mode === m}
          onClick={() => onChange(m)}
        >
          {m === 'light' ? 'Light' : 'Dark'}
        </button>
      ))}
    </div>
  );
}
