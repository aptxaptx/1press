'use client';

import { useActionState } from 'react';
import k from '@/components/community/kit.module.css';
import {
  createCollection,
  updateCollection,
  type FormState,
} from '@/lib/community/actions/collections';

/** Create (no `initial`) or edit a collection's title, description and visibility. */
export function CollectionForm({
  initial,
}: {
  initial?: {
    id: string;
    title: string;
    description: string | null;
    visibility: 'public' | 'private';
  };
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    initial ? updateCollection : createCollection,
    null,
  );
  return (
    <form action={action} className={k.stack}>
      {initial ? <input type="hidden" name="id" value={initial.id} /> : null}
      <label className={k.field}>
        <span className={k.label}>Title</span>
        <input
          name="title"
          className={k.input}
          required
          maxLength={80}
          defaultValue={initial?.title}
        />
      </label>
      <label className={k.field}>
        <span className={k.label}>Description (optional)</span>
        <textarea
          name="description"
          className={k.input}
          maxLength={280}
          rows={2}
          style={{ minHeight: 72 }}
          defaultValue={initial?.description ?? ''}
        />
      </label>
      <fieldset className={k.field} style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className={k.label} style={{ marginBottom: 'var(--space-2)' }}>
          Who can see it
        </legend>
        <span className={k.row}>
          <label className={k.row} style={{ gap: 'var(--space-2)', minHeight: 'var(--target)' }}>
            <input
              type="radio"
              name="visibility"
              value="private"
              defaultChecked={(initial?.visibility ?? 'private') === 'private'}
              style={{ width: 20, height: 20, accentColor: 'var(--accent)' }}
            />
            Only me
          </label>
          <label className={k.row} style={{ gap: 'var(--space-2)', minHeight: 'var(--target)' }}>
            <input
              type="radio"
              name="visibility"
              value="public"
              defaultChecked={initial?.visibility === 'public'}
              style={{ width: 20, height: 20, accentColor: 'var(--accent)' }}
            />
            Anyone with the link, listed on /collections
          </label>
        </span>
      </fieldset>
      {state?.error ? (
        <p role="alert" className={k.error}>
          {state.error}
        </p>
      ) : null}
      {state?.ok ? (
        <p role="status" className={k.muted}>
          Saved.
        </p>
      ) : null}
      <span>
        <button type="submit" className={k.button} disabled={pending}>
          {initial
            ? pending
              ? 'Saving'
              : 'Save changes'
            : pending
              ? 'Creating'
              : 'Create collection'}
        </button>
      </span>
    </form>
  );
}
