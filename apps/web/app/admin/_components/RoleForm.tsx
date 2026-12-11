'use client';

import { useActionState } from 'react';
import { changeRole, type ActionState } from '@/lib/admin/actions';
import s from '../admin.module.css';

export function RoleForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(changeRole, {});
  return (
    <form action={action} className={s.formRow}>
      <div className={s.field}>
        <label htmlFor="role-handle">Handle</label>
        <input
          className={s.input}
          id="role-handle"
          name="handle"
          required
          autoComplete="off"
          spellCheck={false}
          placeholder="handle"
        />
      </div>
      <div className={s.field}>
        <label htmlFor="role-role">New role</label>
        <select className={s.input} id="role-role" name="role" defaultValue="member">
          <option value="member">Member</option>
          <option value="creator">Creator</option>
          <option value="curator">Curator</option>
          <option value="admin">Admin</option>
        </select>
      </div>
      <button className={s.primary} type="submit" disabled={pending}>
        Change role
      </button>
      <p role="status" className={state.error ? s.error : s.ok}>
        {state.error ?? state.ok ?? ''}
      </p>
    </form>
  );
}
