'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { emptyProgress, type LocalProgress } from '@1press/tools/learn/client';

/** Local Learn progress for signed-out visitors (and the source merged into an account on sign-in). */
export const PROGRESS_KEY = 'op-learn-progress';
const EVENT = 'op-learn-progress-change';

let cachedRaw: string | null | undefined;
let cachedValue: LocalProgress = emptyProgress();
const SERVER_VALUE: LocalProgress = emptyProgress();

function isProgress(v: unknown): v is LocalProgress {
  if (!v || typeof v !== 'object') return false;
  const p = v as Partial<LocalProgress>;
  return (
    typeof p.completed === 'object' &&
    p.completed !== null &&
    typeof p.drills === 'object' &&
    p.drills !== null &&
    typeof p.streak === 'object' &&
    p.streak !== null &&
    typeof p.streak.current === 'number'
  );
}

export function readProgress(): LocalProgress {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(PROGRESS_KEY);
  } catch {
    raw = null;
  }
  if (raw === cachedRaw) return cachedValue;
  cachedRaw = raw;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    cachedValue = isProgress(parsed) ? parsed : emptyProgress();
  } catch {
    cachedValue = emptyProgress();
  }
  return cachedValue;
}

export function writeProgress(next: LocalProgress): void {
  try {
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked: progress stays in memory for this page only.
    cachedRaw = JSON.stringify(next);
    cachedValue = next;
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === PROGRESS_KEY) onChange();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(EVENT, onChange);
  };
}

/**
 * Local progress plus an updater. `ready` is false during server render and hydration, so
 * callers can avoid flashing "0 lessons" before localStorage is read.
 */
export function useProgress(): {
  progress: LocalProgress;
  ready: boolean;
  update: (fn: (p: LocalProgress) => LocalProgress) => LocalProgress;
} {
  const progress = useSyncExternalStore(subscribe, readProgress, () => SERVER_VALUE);
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const update = useCallback((fn: (p: LocalProgress) => LocalProgress) => {
    const next = fn(readProgress());
    writeProgress(next);
    return next;
  }, []);
  return { progress, ready, update };
}

const noop = () => () => {};

/** Today's UTC day on the client; null during server render (pages are static). */
export function useToday(): string | null {
  return useSyncExternalStore(
    noop,
    () => new Date().toISOString().slice(0, 10),
    () => null,
  );
}
