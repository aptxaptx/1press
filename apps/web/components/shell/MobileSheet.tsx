'use client';

import Link from 'next/link';
import { Dialog, buttonClass } from '@1press/ui';
import { primaryNav } from '@/lib/nav';
import { ThemeToggle } from './ThemeToggle';
import { AccountLink } from './AccountLink';
import s from './Header.module.css';

/** The mobile menu sheet. Loaded on first open by MobileMenu, so Radix stays off first load. */
export function MobileSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const close = () => onOpenChange(false);
  return (
    <Dialog variant="sheet" title="Menu" open={open} onOpenChange={onOpenChange}>
      <nav aria-label="Mobile">
        <ul className={s.sheetList}>
          {primaryNav.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className={s.sheetLink} onClick={close}>
                {item.label}
              </Link>
            </li>
          ))}
          <li>
            <AccountLink className={s.sheetLink} onClick={close} />
          </li>
        </ul>
        <Link href="/press" className={buttonClass('primary', 'md', s.sheetPress)} onClick={close}>
          Press my app
        </Link>
        <div className={s.sheetTheme}>
          <span>Theme</span>
          <ThemeToggle />
        </div>
      </nav>
    </Dialog>
  );
}
