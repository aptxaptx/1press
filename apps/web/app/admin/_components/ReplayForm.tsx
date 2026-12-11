'use client';

import { useActionState, useState } from 'react';
import { replayDeadJobs, type ActionState } from '@/lib/admin/actions';
import s from '../admin.module.css';

/** Two-step replay: arm, then confirm. Puts every dead job of one kind back on the queue. */
export function ReplayForm({ kind, dead }: { kind: string; dead: number }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(replayDeadJobs, {});
  const [armed, setArmed] = useState(false);
  return (
    <form
      action={(fd) => {
        setArmed(false);
        action(fd);
      }}
      className={s.inline}
    >
      <input type="hidden" name="kind" value={kind} />
      {armed ? (
        <>
          <span className={s.confirmText}>
            Replay {dead} dead {kind} {dead === 1 ? 'job' : 'jobs'}?
          </span>
          <button className={s.primary} type="submit" disabled={pending}>
            Confirm replay
          </button>
          <button className={s.secondary} type="button" onClick={() => setArmed(false)}>
            Cancel
          </button>
        </>
      ) : (
        <button
          className={s.secondary}
          type="button"
          onClick={() => setArmed(true)}
          disabled={pending}
          aria-label={`Replay ${dead} dead ${kind} ${dead === 1 ? 'job' : 'jobs'}`}
        >
          Replay {dead} dead
        </button>
      )}
      <span role="status" className={state.error ? s.error : s.ok}>
        {state.error ?? state.ok ?? ''}
      </span>
    </form>
  );
}
