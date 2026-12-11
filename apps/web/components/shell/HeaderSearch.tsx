'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import s from './Header.module.css';

// The palette (Radix Dialog) loads on first open, keeping it out of every page's first load.
const CommandPalette = dynamic(() => import('./CommandPalette').then((m) => m.CommandPalette), {
  ssr: false,
});

/** Header search trigger; Cmd+K or Ctrl+K opens the palette from any page. */
export function HeaderSearch() {
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  useEffect(() => {
    if (open) setUsed(true);
  }, [open]);
  // Fetch the palette once the page is idle, so the first Cmd+K opens at once.
  useEffect(() => {
    const load = () => void import('./CommandPalette');
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(load, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(load, 2000);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (
        e.key === '/' &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <>
      <button
        type="button"
        className={s.searchButton}
        onClick={() => setOpen(true)}
        onPointerEnter={() => void import('./CommandPalette')}
        aria-haspopup="dialog"
      >
        <svg viewBox="0 0 20 20" aria-hidden="true" className={s.searchIcon}>
          <circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path
            d="m13.2 13.2 3.8 3.8"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
        <span className={s.searchText}>Search screens, patterns, apps</span>
        <kbd className={s.searchKbd}>⌘K</kbd>
      </button>
      {used ? <CommandPalette open={open} onOpenChange={setOpen} /> : null}
    </>
  );
}
