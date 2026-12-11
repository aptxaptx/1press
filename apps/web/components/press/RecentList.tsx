import Link from 'next/link';
import s from './RecentList.module.css';

export interface RecentItem {
  href: string;
  label: string;
  meta?: string;
}

/** A quiet list of recent public results (presses, Taste DNA cards) so each one is linked. */
export function RecentList({ title, items }: { title: string; items: RecentItem[] }) {
  if (items.length === 0) return null;
  const id = `recent-${title.toLowerCase().replace(/[^a-z]+/g, '-')}`;
  return (
    <section className={s.section} aria-labelledby={id}>
      <h2 id={id} className={s.title}>
        {title}
      </h2>
      <ul className={s.list}>
        {items.map((it) => (
          <li key={it.href}>
            <Link href={it.href} className={s.item}>
              <span className={s.label}>{it.label}</span>
              {it.meta && <span className={s.meta}>{it.meta}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
