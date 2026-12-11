'use client';
/**
 * Live progress of one press, streamed over SSE from /api/press/[id]/events, with a polling
 * fallback. Calls onDone when the press finishes; without it, refreshes the server page.
 */
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { PressStatus } from '@1press/taste/press/types';
import { DONE_COPY, FAILED_COPY, STEPS, stepIndex } from '@/lib/press/copy';
import styles from './PressProgress.module.css';

interface Props {
  id: string;
  initialStatus?: PressStatus;
  retryHref: string;
  onDone?: (id: string) => void;
  onStatus?: (status: PressStatus) => void;
}

export function PressProgress({
  id,
  initialStatus = 'queued',
  retryHref,
  onDone,
  onStatus,
}: Props) {
  const router = useRouter();
  const [status, setStatus] = useState<PressStatus>(initialStatus);
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const finished = useRef(false);
  const callbacks = useRef({ onDone, onStatus });
  callbacks.current = { onDone, onStatus };

  useEffect(() => {
    const started = Date.now();
    const tick = setInterval(() => setSeconds(Math.round((Date.now() - started) / 1000)), 1000);
    let source: EventSource | null = null;
    let poll: ReturnType<typeof setInterval> | null = null;

    const apply = (next: { status: PressStatus; error: string | null }) => {
      if (finished.current) return;
      setStatus(next.status);
      setError(next.error);
      callbacks.current.onStatus?.(next.status);
      if (next.status === 'done' || next.status === 'failed') {
        finished.current = true;
        source?.close();
        if (poll) clearInterval(poll);
        clearInterval(tick);
        if (next.status === 'done') {
          if (callbacks.current.onDone) callbacks.current.onDone(id);
          else router.refresh();
        }
      }
    };

    const startPolling = () => {
      if (poll) return;
      poll = setInterval(async () => {
        try {
          const res = await fetch(`/api/press/${id}`, { cache: 'no-store' });
          if (res.ok) apply(await res.json());
        } catch {
          /* keep polling */
        }
      }, 1500);
    };

    if (typeof EventSource === 'undefined') startPolling();
    else {
      source = new EventSource(`/api/press/${id}/events`);
      source.addEventListener('status', (e) => apply(JSON.parse((e as MessageEvent).data)));
      source.addEventListener('gone', () => {
        source?.close();
        startPolling();
      });
      source.onerror = () => {
        if (source?.readyState === EventSource.CLOSED) startPolling();
      };
    }
    return () => {
      source?.close();
      if (poll) clearInterval(poll);
      clearInterval(tick);
    };
  }, [id, router]);

  const current = stepIndex(status);
  const live =
    status === 'done'
      ? DONE_COPY
      : status === 'failed'
        ? FAILED_COPY
        : `${STEPS[current]?.label ?? ''}. ${STEPS[current]?.detail ?? ''}`;

  return (
    <div className={styles.wrap}>
      <p className={styles.live} aria-live="polite" role="status">
        {live}
      </p>
      {status === 'failed' ? (
        <div className={styles.failed}>
          <p>{plainError(error)}</p>
          <a className={styles.retry} href={retryHref}>
            Try again
          </a>
        </div>
      ) : (
        <ol className={styles.steps}>
          {STEPS.map((s, i) => {
            const state = i < current ? 'done' : i === current ? 'now' : 'next';
            return (
              <li
                key={s.status}
                className={styles.step}
                data-state={state}
                aria-current={state === 'now' ? 'step' : undefined}
              >
                <span className={styles.marker} aria-hidden="true">
                  {state === 'done' ? (
                    <svg viewBox="0 0 16 16">
                      <path d="M3.5 8.5 L6.5 11.5 L12.5 4.5" />
                    </svg>
                  ) : null}
                </span>
                <span className={styles.text}>
                  <span className={styles.label}>{s.label}</span>
                  <span className={styles.detail}>{s.detail}</span>
                </span>
              </li>
            );
          })}
        </ol>
      )}
      {status !== 'failed' && status !== 'done' ? (
        <p className={styles.time}>
          {seconds < 3 ? 'Most presses take under 30 seconds.' : `${seconds} s`}
        </p>
      ) : null}
    </div>
  );
}

function plainError(error: string | null): string {
  if (!error) return 'Something went wrong on our side. Try again in a minute.';
  if (error.length > 160 || /Error:|at \w+ \(|ECONN|stack/i.test(error))
    return 'We could not open that page. Check that it is public and try again.';
  return error;
}
