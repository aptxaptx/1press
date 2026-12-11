'use client';

import { useActionState, useState } from 'react';
import k from '@/components/community/kit.module.css';
import { saveEmailPreferences, type PrefsState } from '@/lib/community/actions/notifications';
import s from './notifications.module.css';

export function EmailPreferences({
  prefs,
  unsubscribed,
}: {
  prefs: readonly { kind: string; label: string; hint: string }[];
  unsubscribed: string[];
}) {
  const [state, action, pending] = useActionState<PrefsState, FormData>(saveEmailPreferences, {});
  const [none, setNone] = useState(unsubscribed.includes('all'));
  return (
    <form action={action} className={k.stack}>
      <fieldset className={s.prefs} disabled={none}>
        <legend className={k.visuallyHidden}>Emails you get</legend>
        {prefs.map((p) => (
          <label key={p.kind} className={s.pref}>
            <input
              type="checkbox"
              name={`email_${p.kind}`}
              defaultChecked={!unsubscribed.includes(p.kind)}
            />
            <span>
              <strong>{p.label}</strong>
              <span className={k.hint}>{p.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <label className={s.pref}>
        <input
          type="checkbox"
          name="none"
          checked={none}
          onChange={(e) => setNone(e.target.checked)}
        />
        <span>
          <strong>Turn off all email</strong>
          <span className={k.hint}>Notifications still show here.</span>
        </span>
      </label>
      <div className={k.row}>
        <button className={k.button} type="submit" disabled={pending}>
          Save email settings
        </button>
        <span role="status" className={`${k.small} ${k.muted}`}>
          {state.ok ?? ''}
        </span>
      </div>
    </form>
  );
}
