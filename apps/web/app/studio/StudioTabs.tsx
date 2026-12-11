import Link from 'next/link';
import s from './patterns.module.css';

const TABS = [
  { href: '/studio', label: 'Patterns' },
  { href: '/studio/systems', label: 'Design systems' },
  { href: '/studio/analytics', label: 'Analytics' },
];

/** Studio sections; curators also see the review queue. */
export function StudioTabs({ current, curator = false }: { current: string; curator?: boolean }) {
  const tabs = curator ? [...TABS, { href: '/studio/review', label: 'Review queue' }] : TABS;
  return (
    <nav aria-label="Studio">
      <ul className={s.tabs}>
        {tabs.map((t) => (
          <li key={t.href}>
            <Link
              className={s.tab}
              href={t.href}
              aria-current={t.href === current ? 'page' : undefined}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
