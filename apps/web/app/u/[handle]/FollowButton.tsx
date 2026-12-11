'use client';

import { useOptimistic, useState, useTransition } from 'react';
import k from '@/components/community/kit.module.css';
import { setFollow } from '@/lib/community/actions/social';

export function FollowButton({
  creatorId,
  handle,
  initial,
  signedIn,
}: {
  creatorId: string;
  handle: string;
  initial: boolean;
  signedIn: boolean;
}) {
  const [following, setFollowing] = useState(initial);
  const [optimistic, setOptimistic] = useOptimistic(following);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!signedIn) {
    return (
      <a className={k.button} href={`/signin?next=${encodeURIComponent(`/@${handle}`)}`}>
        Follow
      </a>
    );
  }

  return (
    <div className={k.stack} style={{ justifyItems: 'end', gap: 'var(--space-1)' }}>
      <button
        type="button"
        className={optimistic ? k.buttonSecondary : k.button}
        aria-pressed={optimistic}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const next = !following;
            setOptimistic(next);
            setError(null);
            const res = await setFollow(creatorId, next, handle);
            if (res.ok) setFollowing(next);
            else setError(res.error);
          })
        }
      >
        {optimistic ? 'Following' : 'Follow'}
      </button>
      <span role="status" className={k.error}>
        {error}
      </span>
    </div>
  );
}
