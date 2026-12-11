'use client';

import { useActionState, useRef } from 'react';
import { Button, Input } from '@1press/ui';
import { submitApp, type SubmitState } from '@/lib/curation/actions';
import s from './submit.module.css';

export function SubmitForm({ initialUrl }: { initialUrl?: string }) {
  const form = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<SubmitState, FormData>(async (prev, data) => {
    const next = await submitApp(prev, data);
    if (next.ok) form.current?.reset();
    return next;
  }, {});
  return (
    <form ref={form} action={action} className={s.form}>
      {state.ok ? (
        <p className={s.ok} role="status">
          Thank you. Your submission is in the curator queue.
        </p>
      ) : null}
      <Input
        label="App link"
        name="url"
        type="url"
        inputMode="url"
        required
        placeholder="https://"
        defaultValue={state.values?.url ?? initialUrl}
        hint="The public page you want in the library, such as its pricing or onboarding."
      />
      <div className={s.field}>
        <label htmlFor="note" className={s.label}>
          Why it is good <span className={s.optional}>(optional)</span>
        </label>
        <textarea
          id="note"
          name="note"
          maxLength={500}
          rows={3}
          className={s.textarea}
          defaultValue={state.values?.note}
        />
      </div>
      <div className={s.field}>
        <label htmlFor="screenshots" className={s.label}>
          Screenshots <span className={s.optional}>(optional, up to 4)</span>
        </label>
        <input
          id="screenshots"
          name="screenshots"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          className={s.file}
          aria-describedby="screenshots-hint"
        />
        <p id="screenshots-hint" className={s.hint}>
          PNG, JPEG or WebP, 8 MB each. Leave out personal data.
        </p>
      </div>
      {state.error ? (
        <p className={s.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <div>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? 'Sending' : 'Submit for review'}
        </Button>
      </div>
    </form>
  );
}
