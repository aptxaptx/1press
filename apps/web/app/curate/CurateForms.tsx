'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import {
  featurePattern,
  makeCandidatePattern,
  reviewSubmission,
  type MakePatternState,
  type ReviewState,
} from '@/lib/curation/actions';
import type { Term } from '@/lib/curation/queue';
import s from './curate.module.css';

export function SubmissionReview({
  id,
  screenTypes,
  categories,
}: {
  id: string;
  screenTypes: Term[];
  categories: Term[];
}) {
  const [state, action, pending] = useActionState<ReviewState, FormData>(reviewSubmission, {});
  if (state.done)
    return (
      <p role="status" className={s.done}>
        {state.done}
      </p>
    );
  return (
    <form action={action} className={s.review}>
      <input type="hidden" name="id" value={id} />
      <div className={s.fields}>
        <label className={s.small}>
          Screen type
          <select name="screen_type" className={s.select} defaultValue="">
            <option value="">Not sure</option>
            {screenTypes.map((t) => (
              <option key={t.slug} value={t.slug}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <label className={s.small}>
          Category
          <select name="category" className={s.select} defaultValue="">
            <option value="">Not sure</option>
            {categories.map((t) => (
              <option key={t.slug} value={t.slug}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className={s.small}>
        Reason for the submitter (needed to reject or request changes)
        <textarea name="reason" rows={2} maxLength={500} className={s.select} />
      </label>
      {state.error ? (
        <p role="alert" className={s.error}>
          {state.error}
        </p>
      ) : null}
      <div className={s.actions}>
        <button
          className={s.primary}
          name="decision"
          value="approve"
          type="submit"
          disabled={pending}
        >
          Approve
        </button>
        <button
          className={s.secondary}
          name="decision"
          value="changes"
          type="submit"
          disabled={pending}
        >
          Request changes
        </button>
        <button
          className={s.secondary}
          name="decision"
          value="reject"
          type="submit"
          disabled={pending}
        >
          Reject
        </button>
      </div>
    </form>
  );
}

export function FeatureToggle({
  id,
  title,
  featured,
  eligible,
}: {
  id: string;
  title: string;
  featured: boolean;
  eligible: boolean;
}) {
  const [state, action, pending] = useActionState<ReviewState, FormData>(featurePattern, {});
  const on = state.done ? state.done === 'Featured' : featured;
  return (
    <form action={action} className={s.actions}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="on" value={on ? '0' : '1'} />
      <button
        className={on ? s.secondary : s.primary}
        type="submit"
        disabled={pending || (!on && !eligible)}
        aria-label={`${on ? 'Unfeature' : 'Feature'} ${title}`}
        title={!on && !eligible ? 'Needs a rubric average of 4 and 3 callouts' : undefined}
      >
        {on ? 'Unfeature' : 'Feature'}
      </button>
      {state.error ? (
        <span role="alert" className={s.error}>
          {state.error}
        </span>
      ) : null}
    </form>
  );
}

export function MakePattern({ id, appName }: { id: string; appName: string }) {
  const [state, action, pending] = useActionState<MakePatternState, FormData>(
    makeCandidatePattern,
    {},
  );
  if (state.done)
    return (
      <p role="status" className={s.done}>
        {state.done}. <Link href="/studio/review">Open the review queue</Link>
      </p>
    );
  return (
    <details className={s.make} open={state.error ? true : undefined}>
      <summary className={s.secondary}>Make pattern</summary>
      <form action={action} className={s.review}>
        <input type="hidden" name="id" value={id} />
        <label className={s.small}>
          Title
          <input
            name="title"
            required
            maxLength={120}
            defaultValue={state.values?.title}
            className={s.select}
            placeholder={`${appName} pricing with a yearly toggle`}
          />
        </label>
        <label className={s.small}>
          Why it works: 3 to 5 lines as &ldquo;Title: body&rdquo;, optionally ending in
          #principle-slug
          <textarea
            name="why"
            rows={5}
            required
            defaultValue={state.values?.why}
            className={s.select}
          />
        </label>
        {state.error ? (
          <p role="alert" className={s.error}>
            {state.error}
          </p>
        ) : null}
        <div className={s.actions}>
          <button className={s.primary} type="submit" disabled={pending}>
            Send to review
          </button>
        </div>
      </form>
    </details>
  );
}
