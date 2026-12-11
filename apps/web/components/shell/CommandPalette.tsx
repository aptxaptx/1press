'use client';

import * as D from '@radix-ui/react-dialog';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { track } from '@/lib/community/analytics';
import type { QuickResponse, QuickResult } from '@/lib/library/quick';
import s from './CommandPalette.module.css';

const RECENT_KEY = '1press:recent-searches';
const DEBOUNCE_MS = 120;

function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 5) : [];
  } catch {
    return [];
  }
}

function saveRecent(q: string) {
  const list = [q, ...readRecent().filter((x) => x !== q)].slice(0, 5);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    /* private mode */
  }
}

const KIND_LABEL: Record<QuickResult['kind'], string> = {
  app: 'App',
  pattern: 'Pattern',
  screen: 'Screen',
};

/** Cmd+K search on every page: results as you type, arrow keys to move, Enter to open. */
export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const router = useRouter();
  const listId = useId();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<QuickResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (open) setRecent(readRecent());
  }, [open]);

  useEffect(() => {
    const term = q.trim();
    abort.current?.abort();
    if (!term) {
      setResults([]);
      setLoading(false);
      return;
    }
    const ctl = new AbortController();
    abort.current = ctl;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`, {
          signal: ctl.signal,
        });
        const body = (await res.json()) as QuickResponse;
        if (!ctl.signal.aborted) {
          setResults(body.results);
          setActive(0);
          setLoading(false);
        }
      } catch {
        if (!ctl.signal.aborted) setLoading(false);
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q]);

  const allHref = `/library?q=${encodeURIComponent(q.trim())}`;
  const go = useCallback(
    (href: string) => {
      if (q.trim()) {
        saveRecent(q.trim());
        track('search', { query_length: q.trim().length, results: results.length });
      }
      onOpenChange(false);
      setQ('');
      router.push(href);
    },
    [q, results.length, onOpenChange, router],
  );

  // Options: each result, then "see all results".
  const count = results.length + (q.trim() ? 1 : 0);
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => (count ? (a + 1) % count : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (count ? (a - 1 + count) % count : 0));
    } else if (e.key === 'Enter' && q.trim()) {
      e.preventDefault();
      go(active < results.length ? results[active]!.href : allHref);
    }
  };
  const optionId = (i: number) => `${listId}-opt-${i}`;

  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className={s.overlay} />
        <D.Content className={s.panel} aria-describedby={undefined}>
          <D.Title className="visually-hidden">Search 1press</D.Title>
          <div className={s.field}>
            <svg className={s.icon} viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
              <path
                d="m13.2 13.2 3.8 3.8"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
            <input
              autoFocus
              className={s.input}
              placeholder="Search screens, patterns, apps"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={onKeyDown}
              role="combobox"
              aria-expanded={count > 0}
              aria-controls={listId}
              aria-activedescendant={count > 0 ? optionId(active) : undefined}
              aria-autocomplete="list"
              aria-label="Search 1press"
              enterKeyHint="search"
            />
            <kbd className={s.kbd}>Esc</kbd>
          </div>

          {!q.trim() && recent.length > 0 && (
            <div className={s.section}>
              <p className={s.sectionTitle}>Recent</p>
              <ul className={s.recent}>
                {recent.map((r) => (
                  <li key={r}>
                    <button type="button" className={s.recentItem} onClick={() => setQ(r)}>
                      {r}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!q.trim() && recent.length === 0 && (
            <p className={s.hint}>
              Try “pricing page with yearly toggle”, “onboarding” or “Linear”.
            </p>
          )}

          {q.trim() && (
            <ul
              id={listId}
              role="listbox"
              aria-label="Results"
              className={s.list}
              aria-busy={loading}
            >
              {results.map((r, i) => (
                <li
                  key={`${r.kind}-${r.id}`}
                  id={optionId(i)}
                  role="option"
                  aria-selected={i === active}
                  className={s.option}
                  onMouseMove={() => setActive(i)}
                  onClick={() => go(r.href)}
                >
                  <span className={s.thumb} aria-hidden="true">
                    {r.thumb ? (
                      <img src={r.thumb} alt="" loading="lazy" />
                    ) : (
                      <span className={s.initial}>{r.title.charAt(0)}</span>
                    )}
                  </span>
                  <span className={s.text}>
                    <span className={s.title}>{r.title}</span>
                    <span className={s.sub}>{r.subtitle}</span>
                  </span>
                  <span className={s.kind}>{KIND_LABEL[r.kind]}</span>
                </li>
              ))}
              <li
                id={optionId(results.length)}
                role="option"
                aria-selected={active === results.length}
                className={`${s.option} ${s.all}`}
                onMouseMove={() => setActive(results.length)}
                onClick={() => go(allHref)}
              >
                {loading && results.length === 0
                  ? 'Searching…'
                  : results.length === 0
                    ? `No quick matches. Search the library for “${q.trim()}”`
                    : `See all results for “${q.trim()}”`}
              </li>
            </ul>
          )}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
