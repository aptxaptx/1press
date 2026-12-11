import Link from 'next/link';
import { buttonClass } from '@1press/ui';
import { Logo } from './Logo';
import { NavLinks } from './NavLinks';
import { HeaderSearch } from './HeaderSearch';
import { ThemeToggle } from './ThemeToggle';
import { MobileMenu } from './MobileMenu';
import { AccountLink } from './AccountLink';
import s from './Header.module.css';

export function Header() {
  return (
    <header className={s.header}>
      <div className={s.inner}>
        <Link href="/" className={s.home} aria-label="1press home">
          <Logo />
        </Link>
        <NavLinks />
        <HeaderSearch />
        <div className={s.actions}>
          <span className={s.theme}>
            <ThemeToggle />
          </span>
          <AccountLink className={s.signin} />
          <Link href="/press" className={buttonClass('primary', 'md', s.press)}>
            Press my app
          </Link>
          <MobileMenu />
        </div>
      </div>
    </header>
  );
}
