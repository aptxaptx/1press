'use client';

import { useActionState } from 'react';
import k from '@/components/community/kit.module.css';
import { reviewStudioPattern, type StudioFormState } from '@/lib/community/actions/studio';
import s from '../patterns.module.css';

export function ReviewForm({
  id,
  title,
  kind = 'pattern',
}: {
  id: string;
  title: string;
  kind?: 'pattern' | 'system';
}) {
  const [state, action, pending] = useActionState<StudioFormState, FormData>(
    reviewStudioPattern,
    {},
  );
  if (state.ok) {
    return (
      <p className={k.notice} role="status">
        {state.ok}
      </p>
    );
  }
  return (
    <form action={action} className={k.stack}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="kind" value={kind} />
      <div className={k.field}>
        <label className={k.label} htmlFor={`reason-${id}`}>
          Note to the creator
        </label>
        <textarea
          className={k.input}
          id={`reason-${id}`}
          name="reason"
          rows={3}
          style={{ minHeight: 88 }}
          aria-describedby={`reason-hint-${id}`}
        />
        <span id={`reason-hint-${id}`} className={k.hint}>
          Required to request changes or reject. Judge against the taste standard.
        </span>
      </div>
      {state.error ? (
        <p className={k.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <div className={s.decisions}>
        <button
          className={k.button}
          type="submit"
          name="decision"
          value="approve"
          disabled={pending}
        >
          Approve<span className={k.visuallyHidden}> {title}</span>
        </button>
        <button
          className={k.buttonSecondary}
          type="submit"
          name="decision"
          value="changes"
          disabled={pending}
        >
          Request changes
        </button>
        <button
          className={k.buttonSecondary}
          type="submit"
          name="decision"
          value="reject"
          disabled={pending}
        >
          Reject
        </button>
      </div>
    </form>
  );
}
