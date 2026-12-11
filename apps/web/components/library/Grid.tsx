import Link from 'next/link';
import type { ScreenCard as Card } from '@/lib/library/queries';
import { ScreenCard } from './ScreenCard';
import s from './Grid.module.css';

/** Screen grid; with groupByApp, a heading per app in the order the cards arrive. */
export function Grid({ items, groupByApp = false }: { items: Card[]; groupByApp?: boolean }) {
  if (!groupByApp) {
    return (
      <div className={s.grid}>
        {items.map((c, i) => (
          <ScreenCard key={c.id} card={c} priority={i < 3} />
        ))}
      </div>
    );
  }
  const groups: { slug: string; name: string; items: Card[] }[] = [];
  for (const c of items) {
    const last = groups.at(-1);
    if (last?.slug === c.appSlug) last.items.push(c);
    else groups.push({ slug: c.appSlug, name: c.appName, items: [c] });
  }
  let n = 0;
  return (
    <>
      {groups.map((g) => (
        <section key={g.slug} aria-labelledby={`g-${g.slug}`}>
          <h2 id={`g-${g.slug}`} className={s.groupTitle}>
            <Link href={`/a/${g.slug}`}>{g.name}</Link>
          </h2>
          <div className={s.grid}>
            {g.items.map((c) => (
              <ScreenCard key={c.id} card={c} priority={n++ < 3} />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
