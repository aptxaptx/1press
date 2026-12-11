'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import s from './benchmark.module.css';

interface Props {
  token: string;
  briefTitle: string;
  briefJob: string;
  briefs: Record<string, { title: string; job: string }>;
}

type Phase =
  | { kind: 'choosing' }
  | { kind: 'sending'; pick: 'left' | 'right' }
  | { kind: 'revealed'; pick: 'left' | 'right'; left: string; right: string; counted: boolean }
  | { kind: 'error'; message: string };

export function VoteClient(props: Props) {
  const [token, setToken] = useState(props.token);
  const [brief, setBrief] = useState({ title: props.briefTitle, job: props.briefJob });
  const [phase, setPhase] = useState<Phase>({ kind: 'choosing' });
  const [next, setNext] = useState<{ token: string; brief: string } | null>(null);
  const [done, setDone] = useState(false);
  const [count, setCount] = useState(0);
  const status = useRef<HTMLParagraphElement>(null);

  const vote = useCallback(
    async (pick: 'left' | 'right') => {
      if (phase.kind !== 'choosing') return;
      setPhase({ kind: 'sending', pick });
      try {
        const res = await fetch('/api/benchmark/vote', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ token, pick }),
        });
        const json = (await res.json()) as {
          error?: string;
          counted?: boolean;
          reveal?: { left: string; right: string };
          next?: { token: string; brief: string } | null;
        };
        if (!res.ok || !json.reveal) {
          setPhase({ kind: 'error', message: json.error ?? 'Something went wrong. Try again.' });
          if (res.status === 429 && json.error?.startsWith('Take a moment'))
            setTimeout(() => setPhase({ kind: 'choosing' }), 1200);
          return;
        }
        setPhase({
          kind: 'revealed',
          pick,
          left: json.reveal.left,
          right: json.reveal.right,
          counted: Boolean(json.counted),
        });
        setCount((c) => c + (json.counted ? 1 : 0));
        setNext(json.next ?? null);
        if (!json.next) setDone(true);
      } catch {
        setPhase({ kind: 'error', message: 'Network error. Try again.' });
      }
    },
    [phase.kind, token],
  );

  const goNext = useCallback(() => {
    if (!next) return;
    setToken(next.token);
    const b = props.briefs[next.brief];
    setBrief({ title: b?.title ?? 'Screen', job: b?.job ?? '' });
    setPhase({ kind: 'choosing' });
    setNext(null);
  }, [next, props.briefs]);

  useEffect(() => {
    status.current?.focus();
  }, [phase.kind]);

  const revealed = phase.kind === 'revealed';
  const busy = phase.kind === 'sending';
  const label = (side: 'left' | 'right') => (side === 'left' ? 'Left' : 'Right');

  return (
    <div>
      <div className={s.header}>
        <h2 className={s.h2}>{brief.title}</h2>
        <p className={s.muted}>{brief.job} Which screen is better designed?</p>
      </div>
      <div className={s.pair}>
        {(['left', 'right'] as const).map((side) => {
          const picked =
            (phase.kind === 'revealed' || phase.kind === 'sending') && phase.pick === side;
          return (
            <button
              key={`${token}-${side}`}
              type="button"
              className={`${s.choice} ${picked ? s.picked : ''}`}
              onClick={() => vote(side)}
              disabled={busy || revealed || done}
              aria-pressed={picked}
            >
              <img
                className={s.shot}
                src={`/benchmark/vote/img/${token}/${side}`}
                alt={`${label(side)} screen for ${brief.title}`}
              />
              <span className={s.choiceLabel}>
                <span>{label(side)} is better</span>
                {revealed ? (
                  <span className={s.reveal}>{side === 'left' ? phase.left : phase.right}</span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
      <p className={s.status} ref={status} tabIndex={-1} aria-live="polite">
        {phase.kind === 'sending' ? 'Saving your vote.' : null}
        {phase.kind === 'error' ? phase.message : null}
        {revealed
          ? phase.counted
            ? `Vote saved. ${count} so far.`
            : 'You already voted on this pair, so it was not counted twice.'
          : null}
        {done ? ' That was the last pair for you this month. Thank you.' : null}
      </p>
      {revealed && next ? (
        <div className={s.actions}>
          <button type="button" className={s.primary} onClick={goNext}>
            Next pair
          </button>
        </div>
      ) : null}
    </div>
  );
}
