'use client';

import { usePathname } from 'next/navigation';
import { useId, useRef, useState, useTransition } from 'react';
import {
  createCollectionWith,
  myCollectionsFor,
  setCollected,
} from '@/lib/community/actions/collections';
import { signInHref } from './SocialToggle';
import k from './kit.module.css';
import s from './social.module.css';

type Row = { id: string; title: string; has: boolean };

/**
 * "Collect" control (P9-05): opens a small panel listing the member's collections as toggles,
 * plus a quick "new collection" field. Optimistic per row with rollback.
 */
export function AddToCollection({
  itemType,
  itemId,
  signedIn,
  label,
}: {
  itemType: 'screen' | 'pattern' | 'system' | 'flow';
  itemId: string;
  signedIn: boolean;
  label?: string;
}) {
  const path = usePathname();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [pending, start] = useTransition();
  const toggleRef = useRef<HTMLButtonElement>(null);

  if (!signedIn) {
    return (
      <a className={s.toggle} href={signInHref(path)} title="Sign in to collect">
        Collect{label ? <span className={s.hidden}> {label}</span> : null}
      </a>
    );
  }

  const load = () =>
    start(async () => {
      setError(null);
      const res = await myCollectionsFor(itemType, itemId).catch(() => ({
        ok: false as const,
        error: 'Could not load your collections.',
      }));
      if (res.ok) setRows(res.collections);
      else setError(res.error);
    });

  const flip = (row: Row) => {
    const next = !row.has;
    setRows((rs) => rs?.map((r) => (r.id === row.id ? { ...r, has: next } : r)) ?? null);
    setError(null);
    start(async () => {
      const res = await setCollected(row.id, itemType, itemId, next).catch(() => ({
        ok: false as const,
        error: 'Could not reach 1press. Try again.',
      }));
      if (res.ok) setStatus(next ? `Added to ${row.title}.` : `Removed from ${row.title}.`);
      else {
        setRows((rs) => rs?.map((r) => (r.id === row.id ? { ...r, has: row.has } : r)) ?? null);
        setError(res.error);
      }
    });
  };

  const inAny = rows?.some((r) => r.has) ?? false;

  return (
    <span className={s.reportWrap}>
      <button
        ref={toggleRef}
        type="button"
        className={s.toggle}
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        aria-pressed={inAny || undefined}
        data-testid="collect-button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next && rows === null) load();
        }}
      >
        Collect{label ? <span className={s.hidden}> {label}</span> : null}
      </button>
      {open ? (
        <div
          id={`${id}-panel`}
          className={s.panel}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
              toggleRef.current?.focus();
            }
          }}
        >
          <p className={k.label} id={`${id}-title`}>
            Add to a collection
          </p>
          {rows === null ? (
            <p className={k.muted}>Loading your collections</p>
          ) : rows.length ? (
            <ul className={s.menu} aria-labelledby={`${id}-title`}>
              {rows.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    className={s.menuItem}
                    aria-pressed={r.has}
                    onClick={() => flip(r)}
                  >
                    <span>{r.title}</span>
                    <span aria-hidden="true">{r.has ? 'Added' : 'Add'}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className={k.muted}>You have no collections yet.</p>
          )}
          <form
            className={k.row}
            action={(fd) =>
              start(async () => {
                const title = String(fd.get('title') ?? '');
                const res = await createCollectionWith(title, itemType, itemId).catch(() => ({
                  ok: false as const,
                  error: 'Could not reach 1press. Try again.',
                  id: undefined,
                }));
                if (res.ok && res.id) {
                  setRows((rs) => [{ id: res.id!, title: title.trim(), has: true }, ...(rs ?? [])]);
                  setStatus(`Added to ${title.trim()}.`);
                } else if (!res.ok) setError(res.error);
              })
            }
          >
            <label htmlFor={`${id}-new`} className={s.hidden}>
              New collection title
            </label>
            <input
              id={`${id}-new`}
              name="title"
              className={k.input}
              placeholder="New collection"
              maxLength={80}
              required
              style={{ flex: '1 1 160px', width: 'auto' }}
            />
            <button type="submit" className={k.buttonSecondary} disabled={pending}>
              Create
            </button>
          </form>
          {error ? (
            <p role="alert" className={k.error}>
              {error}
            </p>
          ) : null}
          <p role="status" className={`${k.small} ${k.muted}`}>
            {status}
          </p>
        </div>
      ) : null}
    </span>
  );
}
