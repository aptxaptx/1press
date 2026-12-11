'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Dialog } from '@1press/ui';
import { primaryNav } from '@/lib/nav';
import { ThemeToggle } from './ThemeToggle';
import s from './Header.module.css';

export function MobileMenu() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog
      variant="sheet"
      title="Menu"
      open={open}
      onOpenChange={setOpen}
      trigger={
        <button type="button" className={s.menuButton} aria-label="Menu">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path
              d="M3 6h14M3 10h14M3 14h14"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </button>
      }
    >
      <nav aria-label="Mobile">
        <ul className={s.sheetList}>
          {primaryNav.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className={s.sheetLink} onClick={() => setOpen(false)}>
                {item.label}
              </Link>
            </li>
          ))}
          <li>
            <Link href="/signin" className={s.sheetLink} onClick={() => setOpen(false)}>
              Sign in
            </Link>
          </li>
        </ul>
        <div className={s.sheetTheme}>
          <span>Theme</span>
          <ThemeToggle />
        </div>
      </nav>
    </Dialog>
  );
}
