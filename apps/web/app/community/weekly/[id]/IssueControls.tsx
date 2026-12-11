'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import k from '@/components/community/kit.module.css';
import { sendIssue, setPublished } from '@/lib/community/actions/weekly';

/** Publish or unpublish, then send once. Sending asks for a second press. */
export function IssueControls({
  id,
  published,
  sent,
  recipients,
}: {
  id: string;
  published: boolean;
  sent: boolean;
  recipients: number | null;
}) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState<{ error?: string; ok?: string } | null>(null);
  const [pending, start] = useTransition();

  const run = (
    fn: () => Promise<{ ok: boolean; error?: string; recipients?: number }>,
    ok: (r: { recipients?: number }) => string,
  ) =>
    start(async () => {
      setMsg(null);
      const res: { ok: boolean; error?: string; recipients?: number } = await fn().catch(() => ({
        ok: false,
        error: 'Could not reach 1press. Try again.',
      }));
      if (res.ok) {
        setMsg({ ok: ok(res) });
        setConfirm(false);
        router.refresh();
      } else setMsg({ error: res.error ?? 'Something went wrong.' });
    });

  return (
    <div className={k.card} style={{ maxWidth: 760 }}>
      <div className={k.row}>
        {sent ? (
          <p>
            Sent to {(recipients ?? 0).toLocaleString('en-US')} members. Each issue is sent once.
          </p>
        ) : published ? (
          <>
            {confirm ? (
              <>
                <span>Send to every subscribed member now?</span>
                <button
                  type="button"
                  className={k.button}
                  disabled={pending}
                  onClick={() =>
                    run(
                      () => sendIssue(id),
                      (r) => `Queued for ${r.recipients ?? 0} members.`,
                    )
                  }
                >
                  {pending ? 'Sending' : 'Yes, send'}
                </button>
                <button
                  type="button"
                  className={k.buttonSecondary}
                  onClick={() => setConfirm(false)}
                >
                  Not yet
                </button>
              </>
            ) : (
              <>
                <button type="button" className={k.button} onClick={() => setConfirm(true)}>
                  Send to members
                </button>
                <button
                  type="button"
                  className={k.buttonSecondary}
                  disabled={pending}
                  onClick={() =>
                    run(
                      () => setPublished(id, false),
                      () => 'Moved back to draft.',
                    )
                  }
                >
                  Unpublish
                </button>
              </>
            )}
          </>
        ) : (
          <button
            type="button"
            className={k.button}
            disabled={pending}
            onClick={() =>
              run(
                () => setPublished(id, true),
                () => 'Published to /weekly.',
              )
            }
          >
            Publish
          </button>
        )}
      </div>
      {msg?.error ? (
        <p role="alert" className={k.error}>
          {msg.error}
        </p>
      ) : null}
      <p role="status" className={k.muted}>
        {msg?.ok ?? ''}
      </p>
    </div>
  );
}
