'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import type { Facet, Facets } from '@/lib/library/queries';
import { toSearch, withChange, type LibraryQuery, type Sort } from '@/lib/library/params';
import s from './FilterBar.module.css';

const SORT_LABELS: Record<Sort, string> = {
  relevance: 'Relevance',
  trending: 'Trending',
  new: 'New',
  pulled: 'Most pulled',
};

type SelectKey = 'type' | 'element' | 'flow' | 'category' | 'style' | 'app' | 'platform';
const SELECTS: { key: SelectKey; label: string; any: string }[] = [
  { key: 'type', label: 'Screen type', any: 'All screen types' },
  { key: 'element', label: 'UI element', any: 'All elements' },
  { key: 'flow', label: 'Flow', any: 'All flows' },
  { key: 'category', label: 'Category', any: 'All categories' },
  { key: 'style', label: 'Style', any: 'All styles' },
  { key: 'app', label: 'App', any: 'All apps' },
  { key: 'platform', label: 'Platform', any: 'All platforms' },
];

/** Filters, sort and grouping. Every change is a URL change, so views are shareable. */
export function FilterBar({ query, facets }: { query: LibraryQuery; facets: Facets }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const go = (change: Partial<LibraryQuery>) =>
    start(() => router.push(`/library${toSearch(withChange(query, change))}`, { scroll: false }));

  const select = (key: SelectKey, label: string, any: string, options: Facet[]) => (
    <label key={key} className={s.field}>
      <select
        aria-label={label}
        className={s.select}
        data-active={Boolean(query[key])}
        value={query[key] ?? ''}
        onChange={(e) => go({ [key]: e.target.value || null })}
      >
        <option value="">{any}</option>
        {options.map((o) => (
          <option key={o.slug} value={o.slug}>
            {o.name} ({o.count})
          </option>
        ))}
      </select>
    </label>
  );

  const sorts = (Object.keys(SORT_LABELS) as Sort[]).filter((k) => k !== 'relevance' || query.q);

  return (
    <div className={s.wrap} aria-busy={pending}>
      <div className={s.bar}>
        <div className={s.tabs} role="group" aria-label="Sort">
          {sorts.map((k) => (
            <button
              key={k}
              type="button"
              className={s.tab}
              aria-pressed={query.sort === k}
              onClick={() => go({ sort: k })}
            >
              {SORT_LABELS[k]}
            </button>
          ))}
        </div>
        <div className={s.view}>
          <fieldset className={s.segment}>
            <legend className="visually-hidden">Theme</legend>
            {([null, 'light', 'dark'] as const).map((t) => (
              <button
                key={t ?? 'auto'}
                type="button"
                aria-pressed={(query.theme ?? null) === t}
                title={t === null ? 'Light where captured, otherwise dark' : undefined}
                onClick={() => go({ theme: t })}
              >
                {t === null ? 'Auto' : t === 'light' ? 'Light' : 'Dark'}
              </button>
            ))}
          </fieldset>
          <fieldset className={s.segment}>
            <legend className="visually-hidden">Group</legend>
            <button
              type="button"
              aria-pressed={query.group === 'none'}
              onClick={() => go({ group: 'none' })}
            >
              All
            </button>
            <button
              type="button"
              aria-pressed={query.group === 'app'}
              onClick={() => go({ group: 'app' })}
            >
              By app
            </button>
          </fieldset>
        </div>
      </div>
      <div className={s.fields}>
        {SELECTS.map((f) => select(f.key, f.label, f.any, facets[f.key]))}
        <label className={`${s.field} ${s.colorField}`} data-active={Boolean(query.color)}>
          <span
            className={s.colorDot}
            style={{ background: query.color ?? undefined }}
            aria-hidden="true"
          />
          <span>{query.color ? query.color : 'Color'}</span>
          <input
            type="color"
            className={s.color}
            value={query.color ?? '#5b45e0'}
            onChange={(e) => go({ color: e.target.value })}
            aria-label="Filter by color"
          />
        </label>
      </div>
    </div>
  );
}
