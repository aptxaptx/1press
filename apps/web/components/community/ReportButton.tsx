'use client';

import { usePathname } from 'next/navigation';
import { useId, useRef, useState, useTransition } from 'react';
import { REPORT_REASONS } from '@1press/community/social';
import { reportItem } from '@/lib/community/actions/comments';
import { signInHref } from './SocialToggle';
import k from './kit.module.css';
import s from './social.module.css';

/**
 * Report an item or a comment with a reason (P9-03). Opens an inline form; reports go to the
 * curator queue at /community/moderation.
 */
export function ReportButton({
  itemType,
  itemId,
  signedIn,
  label = 'Report',
}: {
  itemType: string;
  itemId: string;
  signedIn: boolean;
  label?: string;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const id = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);

  if (!signedIn) {
    return (
      <a className={s.link} href={signInHref(path)} title="Sign in to report">
        {label}
      </a>
    );
  }
  if (sent) {
    return (
      <span role="status" className={s.link} style={{ cursor: 'default' }}>
        Reported. A curator will look at it.
      </span>
    );
  }

  return (
    <span className={s.reportWrap}>
      <button
        ref={toggleRef}
        type="button"
        className={s.link}
        aria-expanded={open}
        aria-controls={`${id}-form`}
        onClick={() => setOpen((o) => !o)}
      >
        {label}
      </button>
      {open ? (
        <form
          id={`${id}-form`}
          className={s.panel}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
              toggleRef.current?.focus();
            }
          }}
          action={(fd) =>
            start(async () => {
              setError(null);
              const res = await reportItem({
                itemType,
                itemId,
                reason: String(fd.get('reason') ?? ''),
                note: String(fd.get('note') ?? ''),
              }).catch(() => ({ ok: false as const, error: 'Could not reach 1press. Try again.' }));
              if (res.ok) setSent(true);
              else setError(res.error);
            })
          }
        >
          <fieldset>
            <legend>What is wrong?</legend>
            {Object.entries(REPORT_REASONS).map(([value, text], i) => (
              <label key={value} className={s.choice}>
                <input type="radio" name="reason" value={value} defaultChecked={i === 0} required />
                {text}
              </label>
            ))}
          </fieldset>
          <label className={k.field}>
            <span className={k.label}>Details (optional)</span>
            <textarea
              className={k.input}
              name="note"
              maxLength={900}
              rows={3}
              style={{ minHeight: 88 }}
            />
          </label>
          {error ? (
            <p role="alert" className={k.error}>
              {error}
            </p>
          ) : null}
          <span className={k.row}>
            <button type="submit" className={k.button} disabled={pending}>
              {pending ? 'Sending' : 'Send report'}
            </button>
            <button type="button" className={k.buttonGhost} onClick={() => setOpen(false)}>
              Cancel
            </button>
          </span>
        </form>
      ) : null}
    </span>
  );
}
