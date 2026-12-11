'use client';

import { useEffect, useState } from 'react';
import { THEME_COOKIE, type Theme } from '@/lib/theme';
import s from './ThemeToggle.module.css';

function current(): Theme {
  const set = document.documentElement.dataset.theme;
  if (set === 'light' || set === 'dark') return set;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme | null>(null);
  useEffect(() => setTheme(current()), []);

  function toggle() {
    const next: Theme = current() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_COOKIE, next);
    } catch {
      /* private mode: theme lasts for this page only */
    }
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    setTheme(next);
  }

  const label = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
  return (
    <button type="button" className={s.toggle} onClick={toggle} aria-label={label} title={label}>
      <svg viewBox="0 0 20 20" aria-hidden="true" className={s.icon}>
        <circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M10 3.5a6.5 6.5 0 0 1 0 13z" fill="currentColor" />
      </svg>
    </button>
  );
}

/** Runs before paint so the stored theme never flashes. Kept tiny and inline. */
export const themeScript = `(function(){try{var t=localStorage.getItem('${THEME_COOKIE}');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}})()`;
