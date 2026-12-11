import Link from 'next/link';
import s from './account.module.css';

const LINKS = [
  { href: '/me', label: 'Overview' },
  { href: '/feed', label: 'Feed' },
  { href: '/me/saved', label: 'Saved' },
  { href: '/me/collections', label: 'Collections' },
  { href: '/me/workspace', label: 'Workspace' },
  { href: '/me/keys', label: 'API keys' },
  { href: '/me/notifications', label: 'Notifications' },
  { href: '/me/privacy', label: 'Privacy' },
  { href: '/brand', label: 'Brand builder' },
] as const;

export function AccountNav({
  current,
  role = 'member',
}: {
  current: (typeof LINKS)[number]['href'];
  role?: string;
}) {
  const staff = [
    ...(role === 'creator' || role === 'curator' || role === 'admin'
      ? [{ href: '/studio', label: 'Studio' }]
      : []),
    ...(role === 'curator' || role === 'admin'
      ? [{ href: '/curate', label: 'Curator queue' }]
      : []),
    ...(role === 'admin' ? [{ href: '/admin', label: 'Admin' }] : []),
  ];
  return (
    <nav aria-label="Account" className={s.nav}>
      <ul>
        {LINKS.map((l) => (
          <li key={l.href}>
            <Link href={l.href} aria-current={l.href === current ? 'page' : undefined}>
              {l.label}
            </Link>
          </li>
        ))}
        {staff.map((l) => (
          <li key={l.href}>
            <Link href={l.href}>{l.label}</Link>
          </li>
        ))}
      </ul>
      <form action="/auth/signout" method="post">
        <button type="submit" className={s.signout}>
          Sign out
        </button>
      </form>
    </nav>
  );
}
