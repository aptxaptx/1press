'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import k from '@/components/community/kit.module.css';
import { deleteCollection } from '@/lib/community/actions/collections';

export function DeleteCollection({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!confirm) {
    return (
      <span>
        <button
          type="button"
          className={k.buttonGhost}
          style={{ color: 'var(--danger)', paddingLeft: 0 }}
          onClick={() => setConfirm(true)}
        >
          Delete collection
        </button>
      </span>
    );
  }
  return (
    <div className={k.stack} role="group" aria-label="Confirm delete">
      <p>Delete “{title}”? The items stay in the library; only this collection goes.</p>
      <span className={k.row}>
        <button
          type="button"
          className={k.button}
          style={{ background: 'var(--danger)' }}
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await deleteCollection(id);
              if (res.ok) router.push('/me/collections');
              else setError(res.error);
            })
          }
        >
          Delete
        </button>
        <button type="button" className={k.buttonSecondary} onClick={() => setConfirm(false)}>
          Keep it
        </button>
      </span>
      {error ? (
        <p role="alert" className={k.error}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
