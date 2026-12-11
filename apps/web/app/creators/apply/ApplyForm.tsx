'use client';

import { useActionState } from 'react';
import k from '@/components/community/kit.module.css';
import { applyAsCreator, type FormState } from '@/lib/community/actions/creators';
import s from '../creators.module.css';

export function ApplyForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(applyAsCreator, {});
  if (state.ok)
    return (
      <p className={k.notice} role="status">
        {state.ok}
      </p>
    );
  return (
    <form action={action} className={s.form}>
      <div className={k.field}>
        <label className={k.label} htmlFor="portfolio">
          Portfolio link
        </label>
        <input
          className={k.input}
          id="portfolio"
          name="portfolio"
          type="url"
          required
          placeholder="https://"
          autoComplete="url"
        />
      </div>
      <div className={k.field}>
        <label className={k.label} htmlFor="note">
          Note for the curators
        </label>
        <textarea
          className={k.input}
          id="note"
          name="note"
          maxLength={1000}
          aria-describedby="note-hint"
        />
        <span className={k.hint} id="note-hint">
          What you design, and one piece of work you are proud of.
        </span>
      </div>
      {state.error ? (
        <p className={k.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <div>
        <button className={k.button} type="submit" disabled={pending}>
          {pending ? 'Sending' : 'Send application'}
        </button>
      </div>
    </form>
  );
}
