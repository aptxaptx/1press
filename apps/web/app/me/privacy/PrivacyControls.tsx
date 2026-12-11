'use client';

import { useActionState, useEffect, useId, useState } from 'react';
import k from '@/components/community/kit.module.css';
import { deleteMyAccount, type DeleteState } from '@/lib/community/actions/privacy';
import { OPT_OUT_COOKIE, setAnalyticsOptOut } from '@/lib/community/analytics';

export function AnalyticsChoice() {
  const [off, setOff] = useState<boolean | null>(null);
  useEffect(() => {
    setOff(document.cookie.split('; ').includes(`${OPT_OUT_COOKIE}=off`));
  }, []);
  if (off === null) return <p className={k.muted}>Checking this device</p>;
  return (
    <div className={k.row}>
      <p role="status">
        {off ? 'Analytics are off on this device.' : 'Analytics are allowed on this device.'}
      </p>
      <button
        type="button"
        className={k.buttonSecondary}
        onClick={() => {
          setAnalyticsOptOut(!off);
          setOff(!off);
        }}
      >
        {off ? 'Turn analytics on' : 'Turn analytics off'}
      </button>
    </div>
  );
}

export function DeleteAccount({ handle }: { handle: string | null }) {
  const id = useId();
  const word = handle ?? 'delete';
  const [value, setValue] = useState('');
  const [state, action, pending] = useActionState<DeleteState, FormData>(deleteMyAccount, null);
  return (
    <form action={action} className={k.stack}>
      <label className={k.field} htmlFor={`${id}-confirm`}>
        <span className={k.label}>
          Type <strong>{word}</strong> to confirm
        </span>
      </label>
      <input
        id={`${id}-confirm`}
        name="confirm"
        className={k.input}
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        aria-describedby={state?.error ? `${id}-error` : undefined}
      />
      {state?.error ? (
        <p id={`${id}-error`} role="alert" className={k.error}>
          {state.error}
        </p>
      ) : null}
      <span>
        <button
          type="submit"
          className={k.button}
          style={{ background: 'var(--danger)' }}
          disabled={pending || value.trim().replace(/^@/, '') !== word}
        >
          {pending ? 'Deleting' : 'Delete my account'}
        </button>
      </span>
    </form>
  );
}
