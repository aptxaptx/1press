'use client';

import { useActionState } from 'react';
import { Button, Input } from '@1press/ui';
import { requestMagicLink, type SignInState } from '@/lib/auth/actions';
import s from './signin.module.css';

export function SignInForm({ next, mock }: { next: string; mock: boolean }) {
  const [state, action, pending] = useActionState<SignInState, FormData>(requestMagicLink, {
    status: 'idle',
  });

  if (state.status === 'sent')
    return (
      <div className={s.sent} role="status">
        <p>
          Check <strong>{state.email}</strong> for a sign-in link. It works once, for 15 minutes.
        </p>
        {state.devLink ? (
          <p className={s.dev}>
            Development mode: email is not set up, so here is the link.{' '}
            <a href={state.devLink} data-testid="dev-magic-link">
              Open sign-in link
            </a>
          </p>
        ) : null}
      </div>
    );

  return (
    <form action={action} className={s.form}>
      <input type="hidden" name="next" value={next} />
      <Input
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.email}
        error={state.status === 'error' ? state.message : undefined}
        hint={mock ? 'Development mode: the link appears here instead of in an email.' : undefined}
      />
      <Button type="submit" variant="primary" disabled={pending}>
        {pending ? 'Sending link' : 'Email me a sign-in link'}
      </Button>
    </form>
  );
}
