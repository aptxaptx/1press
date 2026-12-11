'use client';

import { useActionState } from 'react';
import { Button, Input } from '@1press/ui';
import { fileTakedown, type TakedownState } from '@/lib/curation/takedown';
import s from './takedown.module.css';

export function TakedownForm() {
  const [state, action, pending] = useActionState<TakedownState, FormData>(fileTakedown, {});
  if (state.ok)
    return (
      <p role="status" className={s.ok}>
        Thank you. We have your request and will reply by email within 48 hours.
      </p>
    );
  return (
    <form action={action} className={s.form}>
      <Input
        label="Your email"
        name="contact"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.contact}
      />
      <Input
        label="Your name or company"
        name="name"
        autoComplete="organization"
        defaultValue={state.values?.name}
      />
      <Input
        label="1press link"
        name="url"
        type="url"
        required
        placeholder="https://1press.com/screens/…"
        defaultValue={state.values?.url}
      />
      <div className={s.field}>
        <label htmlFor="reason" className={s.label}>
          What is yours, and what should we do?
        </label>
        <textarea
          id="reason"
          name="reason"
          rows={5}
          required
          maxLength={4000}
          className={s.textarea}
        />
      </div>
      <label className={s.check}>
        <input type="checkbox" name="confirm" required defaultChecked={state.values?.confirm} />
        <span>I confirm this is accurate and I own the work or act for its owner.</span>
      </label>
      {state.error ? (
        <p role="alert" className={s.error}>
          {state.error}
        </p>
      ) : null}
      <div>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? 'Sending' : 'Send request'}
        </Button>
      </div>
    </form>
  );
}
