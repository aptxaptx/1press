'use client';

import { useActionState } from 'react';
import k from '@/components/community/kit.module.css';
import { startClaim, verifyClaim, type ClaimFormState } from '@/lib/community/actions/claims';
import s from './claim.module.css';

export function StartClaim({
  type,
  id,
  domain,
  emailMatches,
}: {
  type: string;
  id: string;
  domain: string;
  emailMatches: boolean;
}) {
  const [state, action, pending] = useActionState<ClaimFormState, FormData>(startClaim, {});
  return (
    <form action={action} className={k.stack}>
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="id" value={id} />
      <fieldset className={s.methods}>
        <legend className={k.label}>How will you prove you own {domain}?</legend>
        <label className={s.method}>
          <input type="radio" name="method" value="dns" defaultChecked={!emailMatches} />
          <span>
            <strong>DNS record</strong>
            <span className={k.hint}>
              Add a TXT record to {domain}. Works for any team member with DNS access.
            </span>
          </span>
        </label>
        <label className={s.method} aria-disabled={!emailMatches}>
          <input
            type="radio"
            name="method"
            value="email"
            defaultChecked={emailMatches}
            disabled={!emailMatches}
          />
          <span>
            <strong>Email on the domain</strong>
            <span className={k.hint}>
              {emailMatches
                ? `Your sign-in email is on ${domain}.`
                : `Sign in with an email on ${domain} to use this.`}
            </span>
          </span>
        </label>
      </fieldset>
      {state.error ? (
        <p className={k.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <div className={k.row}>
        <button className={k.button} type="submit" disabled={pending}>
          Start claim
        </button>
      </div>
    </form>
  );
}

export function VerifyClaim({ id, label }: { id: string; label: string }) {
  const [state, action, pending] = useActionState<ClaimFormState, FormData>(verifyClaim, {});
  return (
    <form action={action} className={k.stack}>
      <input type="hidden" name="id" value={id} />
      <div className={k.row}>
        <button className={k.button} type="submit" disabled={pending}>
          {label}
        </button>
      </div>
      {state.error ? (
        <div role="alert" className={k.stack} style={{ gap: 'var(--space-2)' }}>
          <p className={k.error}>{state.error}</p>
          {state.records?.length ? (
            <p className={k.small}>
              Records found: <code>{state.records.join(', ')}</code>
            </p>
          ) : null}
        </div>
      ) : null}
      {state.ok ? (
        <p className={k.notice} role="status">
          {state.ok}
        </p>
      ) : null}
    </form>
  );
}
