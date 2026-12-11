'use client';

import { useRouter } from 'next/navigation';
import { useId, useRef, useState, useTransition } from 'react';
import { COMMENT_MAX } from '@1press/community/social';
import { postComment } from '@/lib/community/actions/comments';
import k from './kit.module.css';
import c from './comments.module.css';

/** New comment or reply. On success the server thread re-renders (router.refresh). */
export function CommentForm({
  itemType,
  itemId,
  parentId = null,
  path,
  autoFocus = false,
  onDone,
  label = 'Add a comment',
  submit = 'Post comment',
}: {
  itemType: string;
  itemId: string;
  parentId?: string | null;
  path: string;
  autoFocus?: boolean;
  onDone?: () => void;
  label?: string;
  submit?: string;
}) {
  const router = useRouter();
  const id = useId();
  const ref = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      ref={ref}
      className={c.form}
      action={(fd) =>
        start(async () => {
          setError(null);
          const res = await postComment({
            itemType,
            itemId,
            parentId,
            body: String(fd.get('body') ?? ''),
            path,
          }).catch(() => ({ ok: false as const, error: 'Could not reach 1press. Try again.' }));
          if (!res.ok) {
            setError(res.error);
            return;
          }
          ref.current?.reset();
          onDone?.();
          router.refresh();
        })
      }
    >
      <label htmlFor={`${id}-body`} className={k.label}>
        {label}
      </label>
      <textarea
        id={`${id}-body`}
        name="body"
        className={k.input}
        required
        maxLength={COMMENT_MAX}
        rows={parentId ? 3 : 4}
        autoFocus={autoFocus}
        aria-describedby={error ? `${id}-error` : undefined}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) ref.current?.requestSubmit();
          if (e.key === 'Escape' && onDone) onDone();
        }}
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className={k.error}>
          {error}
        </p>
      ) : null}
      <span className={k.row}>
        <button type="submit" className={k.button} disabled={pending}>
          {pending ? 'Posting' : submit}
        </button>
        {onDone ? (
          <button type="button" className={k.buttonGhost} onClick={onDone}>
            Cancel
          </button>
        ) : null}
      </span>
    </form>
  );
}
