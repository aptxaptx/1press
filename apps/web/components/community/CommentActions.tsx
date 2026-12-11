'use client';

import { useRouter } from 'next/navigation';
import { useId, useState, useTransition } from 'react';
import { COMMENT_MAX } from '@1press/community/social';
import { editComment, removeComment } from '@/lib/community/actions/comments';
import { CommentForm } from './CommentForm';
import { ReportButton } from './ReportButton';
import k from './kit.module.css';
import c from './comments.module.css';
import s from './social.module.css';

/** Reply, edit, delete and report for one comment. Edit swaps the body for a textarea. */
export function CommentActions({
  comment,
  itemType,
  itemId,
  path,
  signedIn,
  canReply,
  authorName,
}: {
  comment: { id: string; body: string; mine: boolean; status: string };
  itemType: string;
  itemId: string;
  path: string;
  signedIn: boolean;
  canReply: boolean;
  authorName: string;
}) {
  const router = useRouter();
  const id = useId();
  const [mode, setMode] = useState<'idle' | 'reply' | 'edit' | 'confirm'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const visible = comment.status === 'visible';

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const res = await fn().catch(() => ({
        ok: false,
        error: 'Could not reach 1press. Try again.',
      }));
      if (!res.ok) {
        setError(res.error ?? 'Something went wrong.');
        return;
      }
      setMode('idle');
      router.refresh();
    });

  return (
    <div className={c.actionsWrap}>
      {mode === 'edit' ? (
        <form
          className={c.form}
          action={(fd) => run(() => editComment(comment.id, String(fd.get('body') ?? ''), path))}
        >
          <label htmlFor={`${id}-edit`} className={s.hidden}>
            Edit your comment
          </label>
          <textarea
            id={`${id}-edit`}
            name="body"
            className={k.input}
            defaultValue={comment.body}
            maxLength={COMMENT_MAX}
            required
            rows={3}
            autoFocus
            onKeyDown={(e) => e.key === 'Escape' && setMode('idle')}
          />
          <span className={k.row}>
            <button type="submit" className={k.button} disabled={pending}>
              Save
            </button>
            <button type="button" className={k.buttonGhost} onClick={() => setMode('idle')}>
              Cancel
            </button>
          </span>
        </form>
      ) : null}
      {visible && mode !== 'edit' ? (
        <div className={c.actions}>
          {canReply && signedIn ? (
            <button
              type="button"
              className={s.link}
              aria-expanded={mode === 'reply'}
              onClick={() => setMode(mode === 'reply' ? 'idle' : 'reply')}
            >
              Reply<span className={s.hidden}> to {authorName}</span>
            </button>
          ) : null}
          {comment.mine ? (
            <>
              <button type="button" className={s.link} onClick={() => setMode('edit')}>
                Edit
              </button>
              {mode === 'confirm' ? (
                <span className={c.confirm} role="group" aria-label="Delete this comment?">
                  <span>Delete this comment?</span>
                  <button
                    type="button"
                    className={s.link}
                    style={{ color: 'var(--danger)' }}
                    disabled={pending}
                    onClick={() => run(() => removeComment(comment.id, path))}
                  >
                    Delete
                  </button>
                  <button type="button" className={s.link} onClick={() => setMode('idle')}>
                    Keep
                  </button>
                </span>
              ) : (
                <button type="button" className={s.link} onClick={() => setMode('confirm')}>
                  Delete
                </button>
              )}
            </>
          ) : (
            <ReportButton itemType="comment" itemId={comment.id} signedIn={signedIn} />
          )}
        </div>
      ) : null}
      {error ? (
        <p role="alert" className={k.error}>
          {error}
        </p>
      ) : null}
      {mode === 'reply' ? (
        <CommentForm
          itemType={itemType}
          itemId={itemId}
          parentId={comment.id}
          path={path}
          autoFocus
          label={`Reply to ${authorName}`}
          submit="Post reply"
          onDone={() => setMode('idle')}
        />
      ) : null}
    </div>
  );
}
