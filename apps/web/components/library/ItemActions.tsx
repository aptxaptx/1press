'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { useToast } from '@1press/ui';
import { setSave, setVote } from '@/lib/community/actions/social';
import s from './ItemActions.module.css';

/** Save, vote, share and report. Save and vote ask for sign-in only when used. */
export function ItemActions({
  itemType,
  itemId,
  path,
  reportHref,
}: {
  itemType: 'pattern' | 'screen' | 'flow';
  itemId: string;
  path: string;
  reportHref: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [saved, setSaved] = useState(false);
  const [voted, setVoted] = useState(false);
  const [, start] = useTransition();

  const toggle = (kind: 'save' | 'vote') =>
    start(async () => {
      const next = kind === 'save' ? !saved : !voted;
      (kind === 'save' ? setSaved : setVoted)(next);
      const res = await (kind === 'save' ? setSave : setVote)(itemType, itemId, next);
      if (!res.ok) {
        (kind === 'save' ? setSaved : setVoted)(!next);
        if (res.signIn) router.push(`/signin?next=${encodeURIComponent(path)}`);
        else toast({ title: res.error, tone: 'danger' });
      } else if (kind === 'save' && next) {
        toast({ title: 'Saved', description: 'Find it in your saved items.', tone: 'success' });
      }
    });

  async function share() {
    const url = `${window.location.origin}${path}`;
    if (navigator.share) {
      await navigator.share({ url }).catch(() => undefined);
      return;
    }
    await navigator.clipboard.writeText(url).catch(() => undefined);
    toast({ title: 'Link copied' });
  }

  return (
    <div className={s.row}>
      <button
        type="button"
        className={s.action}
        aria-pressed={saved}
        onClick={() => toggle('save')}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path
            d="M5 3.5h10v13l-5-3.5-5 3.5z"
            fill={saved ? 'currentColor' : 'none'}
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
        {saved ? 'Saved' : 'Save'}
      </button>
      <button
        type="button"
        className={s.action}
        aria-pressed={voted}
        onClick={() => toggle('vote')}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path
            d="M10 4l5.5 7h-11z"
            fill={voted ? 'currentColor' : 'none'}
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
        {voted ? 'Voted' : 'Vote'}
      </button>
      <button type="button" className={s.action} onClick={share}>
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path
            d="M10 3v10M6 7l4-4 4 4M4 12v4h12v-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        Share
      </button>
      <a className={`${s.action} ${s.report}`} href={reportHref}>
        Report
      </a>
    </div>
  );
}
