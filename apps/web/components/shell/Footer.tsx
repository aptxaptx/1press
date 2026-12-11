import Link from 'next/link';
import { footerNav } from '@/lib/nav';
import { Logo } from './Logo';
import s from './Footer.module.css';

export function Footer() {
  return (
    <footer className={s.footer}>
      <div className={s.inner}>
        <div className={s.brand}>
          <Logo />
          <p className={s.tagline}>
            Taste, in one press. Every screen credited to the people who made it.
          </p>
        </div>
        {footerNav.map((group) => (
          <nav key={group.title} aria-label={group.title} className={s.group}>
            <h2 className={s.title}>{group.title}</h2>
            <ul className={s.list}>
              {group.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className={s.link}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className={s.base}>
        <p>
          Screens shown for study and credited to their makers. Reprints are inspired by, never
          affiliated with, the apps they reference.
        </p>
      </div>
    </footer>
  );
}
