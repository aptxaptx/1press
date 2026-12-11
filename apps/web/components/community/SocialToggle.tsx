'use client';

import { usePathname } from 'next/navigation';
import { useOptimistic, useRef, useState, useTransition, type ReactNode } from 'react';
import type { ActionResult } from '@/lib/community/actions/social';
import s from './social.module.css';

export type SocialItemType = 'screen' | 'pattern' | 'system' | 'flow' | 'collection';

export interface ToggleProps {
  itemType: SocialItemType;
  itemId: string;
  /** Whether the viewer has saved (or upvoted) already. */
  initial: boolean;
  /** Public count from the item_social view. */
  count: number;
  signedIn: boolean;
  /** Hide the count on dense cards. */
  showCount?: boolean;
  /** Item name for screen readers, e.g. the pattern title, so a grid of buttons reads distinctly. */
  label?: string;
}

export function signInHref(path: string): string {
  return `/signin?next=${encodeURIComponent(path || '/')}`;
}

function Count({ n, noun }: { n: number; noun: string }) {
  return (
    <span className={s.count}>
      {n.toLocaleString('en-US')}
      <span className={s.hidden}> {noun}</span>
    </span>
  );
}

/**
 * Shared optimistic toggle for save and vote (P9-01). The state and count flip at once; when the
 * server action fails (or the network does) both roll back and the error is announced. Visitors
 * get a link to sign in that returns them to this page.
 */
export function SocialToggle({
  itemType,
  itemId,
  initial,
  count,
  signedIn,
  showCount = true,
  label,
  verb,
  doneVerb,
  noun,
  icon,
  action,
  testId,
}: ToggleProps & {
  verb: string;
  doneVerb: string;
  noun: string;
  icon: (on: boolean) => ReactNode;
  action: (itemType: string, itemId: string, on: boolean) => Promise<ActionResult>;
  testId: string;
}) {
  const path = usePathname();
  const [state, setState] = useState({ on: initial, count });
  const [optimistic, setOptimistic] = useOptimistic(state);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const busy = useRef(false);

  if (!signedIn) {
    return (
      <a
        className={s.toggle}
        href={signInHref(path)}
        title={`Sign in to ${verb.toLowerCase()}`}
        data-testid={testId}
      >
        {icon(false)}
        <span>{verb}</span>
        {label ? <span className={s.hidden}> {label}</span> : null}
        {showCount ? <Count n={count} noun={noun} /> : null}
      </a>
    );
  }

  return (
    <span className={s.toggleWrap}>
      <button
        type="button"
        className={s.toggle}
        aria-pressed={optimistic.on}
        aria-busy={pending || undefined}
        data-testid={testId}
        onClick={() => {
          if (busy.current) return;
          busy.current = true;
          start(async () => {
            const next = { on: !state.on, count: Math.max(0, state.count + (state.on ? -1 : 1)) };
            setOptimistic(next);
            setError(null);
            const res = await action(itemType, itemId, next.on).catch((): ActionResult => ({
              ok: false,
              error: 'Could not reach 1press. Try again.',
            }));
            if (res.ok) setState(next);
            else setError(res.error);
            busy.current = false;
          });
        }}
      >
        {icon(optimistic.on)}
        <span>{optimistic.on ? doneVerb : verb}</span>
        {label ? <span className={s.hidden}> {label}</span> : null}
        {showCount ? <Count n={optimistic.count} noun={noun} /> : null}
      </button>
      {error ? (
        <span role="alert" className={s.error}>
          {error}
        </span>
      ) : null}
    </span>
  );
}
