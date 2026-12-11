import Link from 'next/link';
import type { CollectionSummary } from '@/lib/community/collections';
import t from './collections.module.css';

/** A collection as a card: up to three covers, title, owner and count. */
export function CollectionCard({
  c,
  showOwner = true,
}: {
  c: CollectionSummary;
  showOwner?: boolean;
}) {
  return (
    <Link href={`/collections/${c.id}`} className={t.card}>
      <span className={t.covers} aria-hidden="true">
        {[0, 1, 2].map((i) =>
          c.covers[i] ? (
            <img key={i} src={c.covers[i]} alt="" loading="lazy" />
          ) : (
            <span key={i} className={t.blank} />
          ),
        )}
      </span>
      <span className={t.body}>
        <span className={t.title}>{c.title}</span>
        <span className={t.meta}>
          {c.items} {c.items === 1 ? 'item' : 'items'}
          {showOwner ? ` · ${c.ownerName}` : ''}
          {c.visibility === 'private' ? ' · Private' : ''}
        </span>
      </span>
    </Link>
  );
}
