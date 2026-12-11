'use client';

import Link from 'next/link';
import { useRef, useState, useTransition } from 'react';
import { moveItem } from '@1press/community/social';
import t from '@/components/community/collections.module.css';
import k from '@/components/community/kit.module.css';
import { moveCollectionItem, setCollected } from '@/lib/community/actions/collections';

export interface Entry {
  type: string;
  id: string;
  title: string;
  href: string | null;
  label: string;
  imageUrl: string | null;
}

function Arrow({ up }: { up: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      aria-hidden="true"
      style={{ transform: up ? undefined : 'rotate(180deg)' }}
    >
      <path
        d="M8 3v10M3.5 7.5 8 3l4.5 4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * The owner's ordered list (P9-05). Reorder with the up and down buttons or Alt+Arrow keys on a
 * focused row; the move is optimistic and rolls back if the server refuses. Focus follows the
 * moved item and a live region announces the new position.
 */
export function CollectionItems({
  collectionId,
  initial,
}: {
  collectionId: string;
  initial: Entry[];
}) {
  const [items, setItems] = useState(initial);
  const [announce, setAnnounce] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const rowRefs = useRef(new Map<string, HTMLLIElement>());
  const key = (e: Entry) => `${e.type}:${e.id}`;

  const focusRow = (k: string, control?: 'up' | 'down') =>
    requestAnimationFrame(() => {
      const row = rowRefs.current.get(k);
      const btn = control
        ? row?.querySelector<HTMLButtonElement>(`[data-move="${control}"]:not([disabled])`)
        : null;
      (btn ?? row)?.focus();
    });

  const move = (from: number, to: number, control?: 'up' | 'down') => {
    if (to < 0 || to >= items.length || from === to) return;
    const before = items;
    const entry = items[from]!;
    const next = moveItem(items, from, to);
    setItems(next);
    setError(null);
    setAnnounce(`${entry.title} moved to position ${to + 1} of ${next.length}.`);
    focusRow(key(entry), control);
    start(async () => {
      const res = await moveCollectionItem(collectionId, entry.type, entry.id, to).catch(() => ({
        ok: false as const,
        error: 'Could not reach 1press. Try again.',
      }));
      if (!res.ok) {
        setItems(before);
        setError(res.error);
        setAnnounce(`Move failed. ${entry.title} is back at position ${from + 1}.`);
      }
    });
  };

  const remove = (i: number) => {
    const before = items;
    const entry = items[i]!;
    setItems(items.filter((_, j) => j !== i));
    setAnnounce(`${entry.title} removed.`);
    const neighbour = items[i + 1] ?? items[i - 1];
    if (neighbour) focusRow(key(neighbour));
    start(async () => {
      const res = await setCollected(collectionId, entry.type, entry.id, false).catch(() => ({
        ok: false as const,
        error: 'Could not reach 1press. Try again.',
      }));
      if (!res.ok) {
        setItems(before);
        setError(res.error);
      }
    });
  };

  return (
    <div className={k.stack}>
      <p className={`${k.small} ${k.muted}`} id="reorder-help">
        Use the arrows, or focus an item and press Alt+Up or Alt+Down, to change the order.
      </p>
      <ol className={t.rows} aria-describedby="reorder-help">
        {items.map((e, i) => (
          <li
            key={key(e)}
            ref={(el) => {
              if (el) rowRefs.current.set(key(e), el);
              else rowRefs.current.delete(key(e));
            }}
            className={t.row}
            tabIndex={-1}
            data-testid="collection-row"
            onKeyDown={(ev) => {
              if (!ev.altKey) return;
              if (ev.key === 'ArrowUp') {
                ev.preventDefault();
                move(i, i - 1);
              } else if (ev.key === 'ArrowDown') {
                ev.preventDefault();
                move(i, i + 1);
              }
            }}
          >
            <span className={t.pos} aria-hidden="true">
              {i + 1}
            </span>
            <span className={t.rowThumb} aria-hidden="true">
              {e.imageUrl ? <img src={e.imageUrl} alt="" loading="lazy" /> : null}
            </span>
            <span className={t.rowText}>
              {e.href ? (
                <Link href={e.href} className={t.rowTitle}>
                  {e.title}
                </Link>
              ) : (
                <span className={t.rowTitle}>{e.title}</span>
              )}
              <span className={`${k.small} ${k.muted}`}>{e.label}</span>
            </span>
            <span className={t.controls}>
              <button
                type="button"
                className={t.icon}
                data-move="up"
                aria-label={`Move ${e.title} up`}
                disabled={i === 0}
                onClick={() => move(i, i - 1, 'up')}
              >
                <Arrow up />
              </button>
              <button
                type="button"
                className={t.icon}
                data-move="down"
                aria-label={`Move ${e.title} down`}
                disabled={i === items.length - 1}
                onClick={() => move(i, i + 1, 'down')}
              >
                <Arrow up={false} />
              </button>
              <button
                type="button"
                className={t.icon}
                aria-label={`Remove ${e.title}`}
                onClick={() => remove(i)}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M4 4l8 8M12 4l-8 8"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </span>
          </li>
        ))}
      </ol>
      {error ? (
        <p role="alert" className={k.error}>
          {error}
        </p>
      ) : null}
      <p role="status" aria-live="polite" className={t.hiddenLive}>
        {announce}
      </p>
    </div>
  );
}
