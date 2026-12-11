'use client';

import { useActionState } from 'react';
import { Button, CopyButton, Input } from '@1press/ui';
import { createApiKey, type KeyState } from '@/lib/account/keys';
import s from '../account.module.css';

export function CreateKeyForm() {
  const [state, action, pending] = useActionState<KeyState, FormData>(createApiKey, {});
  return (
    <div className={s.panel}>
      {state.created ? (
        <div className={s.once} role="status">
          <p>
            <strong>{state.created.name}</strong> is ready. Copy it now: it is shown only once.
          </p>
          <code className={s.key} data-testid="new-api-key">
            {state.created.key}
          </code>
          <span>
            <CopyButton text={state.created.key} label="Copy key" />
          </span>
        </div>
      ) : null}
      <form action={action} className={s.row}>
        <Input
          className={s.grow}
          label="New key name"
          name="name"
          maxLength={60}
          required
          placeholder="Cursor at work"
          error={state.error}
        />
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? 'Creating' : 'Create key'}
        </Button>
      </form>
    </div>
  );
}
