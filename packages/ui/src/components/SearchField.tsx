'use client';

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  type InputHTMLAttributes,
} from 'react';
import s from './SearchField.module.css';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  label?: string;
  /** Show the keyboard hint and focus the field on Cmd+K / Ctrl+K. */
  shortcut?: boolean;
};

export const SearchField = forwardRef<HTMLInputElement, Props>(function SearchField(
  {
    label = 'Search 1press',
    shortcut = true,
    className,
    placeholder = 'Search screens, patterns, apps',
    ...rest
  },
  ref,
) {
  const inner = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => inner.current as HTMLInputElement);

  useEffect(() => {
    if (!shortcut) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inner.current?.focus();
        inner.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shortcut]);

  return (
    <div className={[s.wrap, className].filter(Boolean).join(' ')}>
      <svg className={s.glass} viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M12.6 12.6 17 17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <input
        ref={inner}
        type="search"
        aria-label={label}
        placeholder={placeholder}
        className={s.input}
        {...rest}
      />
      {shortcut ? (
        <kbd className={s.kbd} aria-hidden="true">
          ⌘K
        </kbd>
      ) : null}
    </div>
  );
});
