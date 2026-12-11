'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import k from '@/components/community/kit.module.css';
import { closeReport, moderateComment } from '@/lib/community/actions/comments';

function useRun() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const res = await fn().catch(() => ({
        ok: false,
        error: 'Could not reach 1press. Try again.',
      }));
      if (res.ok) router.refresh();
      else setError(res.error ?? 'Something went wrong.');
    });
  return { error, pending, run };
}

export function CommentModeration({ id, hidden }: { id: string; hidden: boolean }) {
  const { error, pending, run } = useRun();
  return (
    <div className={k.row}>
      <button
        type="button"
        className={k.buttonSecondary}
        disabled={pending}
        onClick={() => run(() => moderateComment(id, hidden ? 'visible' : 'hidden'))}
      >
        {hidden ? 'Restore' : 'Hide'}
      </button>
      {error ? (
        <span role="alert" className={k.error}>
          {error}
        </span>
      ) : null}
    </div>
  );
}

export function ReportControls({ id, isComment }: { id: string; isComment: boolean }) {
  const { error, pending, run } = useRun();
  const [note, setNote] = useState('');
  return (
    <div className={k.stack} style={{ gap: 'var(--space-2)' }}>
      <label className={k.field}>
        <span className={k.hint}>Resolution note (optional, kept with the report)</span>
        <input
          className={k.input}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
        />
      </label>
      <div className={k.row}>
        {isComment ? (
          <button
            type="button"
            className={k.button}
            disabled={pending}
            onClick={() =>
              run(() => closeReport(id, 'resolved', { resolution: note, hideComment: true }))
            }
          >
            Hide comment and resolve
          </button>
        ) : null}
        <button
          type="button"
          className={isComment ? k.buttonSecondary : k.button}
          disabled={pending}
          onClick={() => run(() => closeReport(id, 'resolved', { resolution: note }))}
        >
          Resolve
        </button>
        <button
          type="button"
          className={k.buttonSecondary}
          disabled={pending}
          onClick={() => run(() => closeReport(id, 'dismissed', { resolution: note }))}
        >
          Dismiss
        </button>
      </div>
      {error ? (
        <p role="alert" className={k.error}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
