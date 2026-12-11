'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import s from './Header.module.css';

const MobileSheet = dynamic(() => import('./MobileSheet').then((m) => m.MobileSheet), {
  ssr: false,
});

export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  return (
    <>
      <button
        type="button"
        className={s.menuButton}
        aria-label="Menu"
        aria-haspopup="dialog"
        aria-expanded={open}
        onPointerEnter={() => void import('./MobileSheet')}
        onClick={() => {
          setUsed(true);
          setOpen(true);
        }}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path
            d="M3 6h14M3 10h14M3 14h14"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </button>
      {used ? <MobileSheet open={open} onOpenChange={setOpen} /> : null}
    </>
  );
}
