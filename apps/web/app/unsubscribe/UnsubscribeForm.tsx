'use client';

import { useActionState } from 'react';
import k from '@/components/community/kit.module.css';
import { unsubscribeWithToken, type UnsubscribeState } from '@/lib/community/actions/notifications';

export function UnsubscribeForm({ token, what }: { token: string; what: string }) {
  const [state, action, pending] = useActionState<UnsubscribeState, FormData>(
    unsubscribeWithToken,
    {},
  );
  if (state.ok) {
    return (
      <p className={k.notice} role="status">
        You will not get {what} anymore.
      </p>
    );
  }
  return (
    <form action={action} className={k.stack}>
      <input type="hidden" name="token" value={token} />
      {state.error ? (
        <p className={k.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <div className={k.row}>
        <button className={k.button} type="submit" disabled={pending}>
          Unsubscribe
        </button>
        <a className={k.buttonGhost} href="/me/notifications">
          Email settings
        </a>
      </div>
    </form>
  );
}
