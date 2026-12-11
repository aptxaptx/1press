'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { primaryNav } from '@/lib/nav';
import s from './Header.module.css';

export function NavLinks() {
  const path = usePathname();
  return (
    <nav aria-label="Primary" className={s.nav}>
      <ul className={s.navList}>
        {primaryNav.map((item) => {
          const active = path === item.href || path.startsWith(`${item.href}/`);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className={s.navLink}
                aria-current={active ? 'page' : undefined}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
