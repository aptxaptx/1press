'use client';

import { setVote } from '@/lib/community/actions/social';
import { SocialToggle, type ToggleProps } from './SocialToggle';

function UpIcon({ filled }: { filled: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M8 2.5 13 9H10v4.5H6V9H3l5-6.5Z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Upvote toggle (P9-01). Votes rank items inside the approved library and feed trending. */
export function VoteButton(props: ToggleProps) {
  return (
    <SocialToggle
      {...props}
      verb="Upvote"
      doneVerb="Upvoted"
      noun="votes"
      testId="vote-button"
      icon={(on) => <UpIcon filled={on} />}
      action={setVote}
    />
  );
}
