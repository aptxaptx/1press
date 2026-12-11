'use client';

import { useActionState } from 'react';
import k from '@/components/community/kit.module.css';
import { saveIssue, type WeeklyFormState } from '@/lib/community/actions/weekly';

export function IssueForm({
  initial,
}: {
  initial?: {
    id: string;
    title: string;
    summary: string | null;
    body: string;
    appSlug: string | null;
  };
}) {
  const [state, action, pending] = useActionState<WeeklyFormState, FormData>(saveIssue, null);
  return (
    <form action={action} className={k.stack} style={{ maxWidth: 760 }}>
      {initial ? <input type="hidden" name="id" value={initial.id} /> : null}
      <label className={k.field}>
        <span className={k.label}>Title</span>
        <input
          name="title"
          className={k.input}
          required
          minLength={3}
          maxLength={120}
          defaultValue={initial?.title}
        />
      </label>
      <label className={k.field}>
        <span className={k.label}>App slug (optional)</span>
        <span className={k.hint}>
          The app this issue breaks down, e.g. linear. Links the issue to /a/[slug].
        </span>
        <input
          name="app"
          className={k.input}
          pattern="[a-z0-9-]*"
          defaultValue={initial?.appSlug ?? ''}
        />
      </label>
      <label className={k.field}>
        <span className={k.label}>Summary</span>
        <span className={k.hint}>
          One or two sentences. Used on /weekly, in the email and as the meta description.
        </span>
        <textarea
          name="summary"
          className={k.input}
          maxLength={280}
          rows={2}
          style={{ minHeight: 72 }}
          defaultValue={initial?.summary ?? ''}
        />
      </label>
      <label className={k.field}>
        <span className={k.label}>Breakdown</span>
        <span className={k.hint}>
          Paragraphs, ## headings, lists, **bold**, `code` and [links](/p/slug). Embed a library
          screen on its own line with ![caption](screen:SCREEN-ID).
        </span>
        <textarea
          name="body"
          className={k.input}
          required
          rows={18}
          style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-1)' }}
          defaultValue={initial?.body}
        />
      </label>
      {state?.error ? (
        <p role="alert" className={k.error}>
          {state.error}
        </p>
      ) : null}
      {state?.ok ? (
        <p role="status" className={k.muted}>
          Saved.
        </p>
      ) : null}
      <span>
        <button type="submit" className={k.button} disabled={pending}>
          {pending ? 'Saving' : initial ? 'Save changes' : 'Save draft'}
        </button>
      </span>
    </form>
  );
}
