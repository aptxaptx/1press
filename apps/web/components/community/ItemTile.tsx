import Link from 'next/link';
import type { ReactNode } from 'react';
import type { ItemCard } from '@/lib/community/items';
import t from './tiles.module.css';

/** A library item as a card: thumbnail, kind, title and credit, with an actions row under it. */
export function ItemTile({
  card,
  actions,
  meta,
}: {
  card: ItemCard;
  actions?: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <article className={t.tile}>
      <Link href={card.href} className={t.link}>
        <span className={t.thumb}>
          {card.imageUrl ? (
            <img src={card.imageUrl} alt="" loading="lazy" width={800} height={500} />
          ) : (
            <span className={t.mark}>{card.label}</span>
          )}
        </span>
        <span className={t.text}>
          <span className={t.kind}>{card.label}</span>
          <span className={t.title}>{card.title}</span>
          {card.credit ? <span className={t.credit}>by {card.credit}</span> : null}
          {meta}
        </span>
      </Link>
      {actions ? <div className={t.actions}>{actions}</div> : null}
    </article>
  );
}

export function TileGrid({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <ul className={t.grid} aria-label={label}>
      {children}
    </ul>
  );
}
