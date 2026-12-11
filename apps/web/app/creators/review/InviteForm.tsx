'use client';

import { useActionState, useState } from 'react';
import k from '@/components/community/kit.module.css';
import { createInvite, type FormState } from '@/lib/community/actions/creators';
import s from '../creators.module.css';

export function InviteForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createInvite, {});
  const [copied, setCopied] = useState(false);
  const link = state.code
    ? `${typeof window === 'undefined' ? '' : window.location.origin}/creators/invite/${state.code}`
    : '';
  return (
    <div className={k.stack}>
      <form action={action} className={k.row}>
        <label className={k.visuallyHidden} htmlFor="invite-note">
          Who is this invite for
        </label>
        <input
          className={k.input}
          style={{ flex: 1, minWidth: 200 }}
          id="invite-note"
          name="note"
          placeholder="Who is this for"
        />
        <button className={k.button} type="submit" disabled={pending}>
          Create invite link
        </button>
      </form>
      {state.error ? <p className={k.error}>{state.error}</p> : null}
      {state.code ? (
        <div className={k.stack} role="status">
          <p>{state.ok}</p>
          <div className={k.row}>
            <code className={s.code}>{link}</code>
            <button
              type="button"
              className={k.buttonSecondary}
              onClick={async () => {
                await navigator.clipboard.writeText(link);
                setCopied(true);
              }}
            >
              {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
