'use client';

import { setSave } from '@/lib/community/actions/social';
import { SocialToggle, type ToggleProps } from './SocialToggle';

function BookmarkIcon({ filled }: { filled: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M4 2.5h8a.5.5 0 0 1 .5.5v10.6L8 10.9l-4.5 2.7V3a.5.5 0 0 1 .5-.5Z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Save toggle for cards and detail pages (P9-01). Optimistic with rollback. */
export function SaveButton(props: ToggleProps) {
  return (
    <SocialToggle
      {...props}
      verb="Save"
      doneVerb="Saved"
      noun="saves"
      testId="save-button"
      icon={(on) => <BookmarkIcon filled={on} />}
      action={setSave}
    />
  );
}
