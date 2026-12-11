'use client';

import { useEffect, useId, useState } from 'react';
import { normalizeHex } from '@1press/taste/color';
import s from './tools.module.css';

/**
 * A color field: native picker plus a text input that accepts hex, rgb() and hsl(). The text
 * stays as typed while invalid and only reports valid colors upward.
 */
export function ColorInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  const id = useId();
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const valid = normalizeHex(text) !== null;
  return (
    <div className={s.field}>
      <label htmlFor={id} className={s.fieldLabel}>
        {label}
      </label>
      <div className={s.colorField}>
        <input
          type="color"
          aria-label={`${label} picker`}
          value={normalizeHex(value) ?? '#000000'}
          onChange={(e) => onChange(e.target.value)}
        />
        <input
          id={id}
          className={s.textInput}
          value={text}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={!valid || undefined}
          onChange={(e) => {
            setText(e.target.value);
            const hex = normalizeHex(e.target.value);
            if (hex) onChange(hex);
          }}
        />
      </div>
    </div>
  );
}
