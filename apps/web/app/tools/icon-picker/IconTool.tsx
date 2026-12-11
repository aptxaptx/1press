'use client';

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
} from 'react';
import { Button, useToast } from '@1press/ui';
import {
  ICON_SETS,
  iconsPrompt,
  loadIconSet,
  renderIconSvg,
  searchIcons,
  type IconEntry,
  type IconSetId,
} from '@1press/tools/icons';
import type { ToolOutput } from '@1press/tools/types';
import { ExportPanel } from '../_components/ExportPanel';
import s from '../_components/tools.module.css';
import c from './icons.module.css';

const SET_IDS: IconSetId[] = ['lucide', 'phosphor', 'heroicons'];
const SIZES = [16, 20, 24, 32] as const;
const RESULT_LIMIT = 96;

type LoadState =
  { status: 'loading' } | { status: 'ready'; entries: IconEntry[] } | { status: 'error' };

async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

function defaultStroke(set: IconSetId): number {
  return ICON_SETS[set].defaultStroke ?? 2;
}

export function IconTool() {
  const toast = useToast();
  const [set, setSet] = useState<IconSetId>('lucide');
  const [query, setQuery] = useState('');
  const [size, setSize] = useState<number>(24);
  const [stroke, setStroke] = useState<number>(defaultStroke('lucide'));
  const [picked, setPicked] = useState<Record<IconSetId, string[]>>({
    lucide: [],
    phosphor: [],
    heroicons: [],
  });
  const [cache, setCache] = useState<Partial<Record<IconSetId, IconEntry[]>>>({});
  const [failed, setFailed] = useState<IconSetId | null>(null);
  const [attempt, setAttempt] = useState(0);
  const deferredQuery = useDeferredValue(query);
  const meta = ICON_SETS[set];

  // Icon data is fetched on demand, one set at a time (D-tools-04); no other page ships it.
  useEffect(() => {
    if (cache[set]) return;
    let live = true;
    setFailed(null);
    loadIconSet(set)
      .then((entries) => {
        if (live) setCache((prev) => ({ ...prev, [set]: entries }));
      })
      .catch(() => {
        if (live) setFailed(set);
      });
    return () => {
      live = false;
    };
  }, [set, cache, attempt]);

  const state: LoadState = cache[set]
    ? { status: 'ready', entries: cache[set] }
    : failed === set
      ? { status: 'error' }
      : { status: 'loading' };

  const entries = state.status === 'ready' ? state.entries : null;
  const results = useMemo(
    () => (entries ? searchIcons(entries, deferredQuery, RESULT_LIMIT) : []),
    [entries, deferredQuery],
  );
  const byName = useMemo(() => new Map((entries ?? []).map((e) => [e.n, e])), [entries]);
  const chosen = picked[set];
  const renderOpts = useMemo(
    () => ({ size, stroke: meta.strokeBased ? stroke : undefined }),
    [size, stroke, meta.strokeBased],
  );

  function chooseSet(next: IconSetId) {
    setSet(next);
    setStroke(defaultStroke(next));
  }

  const copyIcon = useCallback(
    async (entry: IconEntry) => {
      await copyText(renderIconSvg(entry, set, renderOpts));
      setPicked((prev) =>
        prev[set].includes(entry.n) ? prev : { ...prev, [set]: [...prev[set], entry.n] },
      );
      toast({
        title: `Copied ${entry.n} as SVG`,
        description: 'It is also added to your picked icons below.',
      });
    },
    [set, renderOpts, toast],
  );

  function unpick(name: string) {
    setPicked((prev) => ({ ...prev, [set]: prev[set].filter((n) => n !== name) }));
  }

  const tokens = useMemo(
    () => ({ set, size, stroke: meta.strokeBased ? stroke : 0, icons: chosen }),
    [set, size, stroke, meta.strokeBased, chosen],
  );
  const output: ToolOutput = useMemo(
    () => ({
      tool: 'icon-picker',
      tokens: { name: 'Icons', icons: tokens },
      prompt: iconsPrompt(tokens),
    }),
    [tokens],
  );
  const svgBundle = useMemo(
    () =>
      chosen
        .map((n) => byName.get(n))
        .filter((e): e is IconEntry => Boolean(e))
        .map((e) => `<!-- ${e.n} -->\n${renderIconSvg(e, set, renderOpts)}`)
        .join('\n\n'),
    [chosen, byName, set, renderOpts],
  );

  return (
    <div className={s.workspace}>
      <form className={s.controls} onSubmit={(e) => e.preventDefault()} aria-label="Icon settings">
        <fieldset className={c.fieldset}>
          <legend className={s.fieldLabel}>Icon set</legend>
          <div className={s.segmented}>
            {SET_IDS.map((id) => (
              <label key={id}>
                <input
                  type="radio"
                  name="icon-set"
                  value={id}
                  checked={set === id}
                  onChange={() => chooseSet(id)}
                />
                {ICON_SETS[id].label}
              </label>
            ))}
          </div>
          <p className={s.help}>
            {meta.label}, {meta.license} license. Pick one set and use it everywhere.
          </p>
        </fieldset>

        <div className={s.field}>
          <label className={s.fieldLabel} htmlFor="icon-size">
            Size
          </label>
          <select
            id="icon-size"
            className={s.select}
            value={size}
            onChange={(e) => setSize(Number(e.target.value))}
          >
            {SIZES.map((px) => (
              <option key={px} value={px}>
                {px}px
              </option>
            ))}
          </select>
        </div>

        <div className={s.field}>
          <label className={s.fieldLabel} htmlFor="icon-stroke">
            Stroke {meta.strokeBased ? <span className={c.value}>{stroke}</span> : null}
          </label>
          <input
            id="icon-stroke"
            type="range"
            className={c.range}
            min={1}
            max={3}
            step={0.25}
            value={meta.strokeBased ? stroke : 2}
            disabled={!meta.strokeBased}
            onChange={(e) => setStroke(Number(e.target.value))}
            aria-describedby="icon-stroke-help"
          />
          <p id="icon-stroke-help" className={s.help}>
            {meta.strokeBased
              ? `The ${meta.label} default is ${meta.defaultStroke}.`
              : 'Phosphor icons are filled shapes, so stroke does not apply. Use its weights instead.'}
          </p>
        </div>
      </form>

      <div className={s.preview}>
        <section className={s.section} aria-labelledby="icons-title">
          <div className={c.searchRow}>
            <h2 id="icons-title" className={s.sectionTitle}>
              {meta.label} icons
            </h2>
            <label className="visually-hidden" htmlFor="icon-search">
              Search icons
            </label>
            <input
              id="icon-search"
              type="search"
              className={`${s.textInput} ${c.search}`}
              placeholder="Search, e.g. arrow, settings, user"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          </div>

          {state.status === 'loading' ? (
            <p className={s.help} role="status">
              Loading {meta.label} icons
            </p>
          ) : state.status === 'error' ? (
            <div className={c.notice} role="alert">
              <p>Could not load {meta.label} icons.</p>
              <Button size="sm" onClick={() => setAttempt((n) => n + 1)}>
                Try again
              </Button>
            </div>
          ) : (
            <>
              <p className={s.help} role="status" aria-live="polite">
                {results.length === 0
                  ? `No ${meta.label} icons match "${deferredQuery.trim()}". Try a shorter word.`
                  : deferredQuery.trim()
                    ? `${results.length === RESULT_LIMIT ? `Top ${RESULT_LIMIT}` : results.length} of ${state.entries.length} icons. Press an icon to copy its SVG.`
                    : `${state.entries.length} icons. Press an icon to copy its SVG.`}
              </p>
              <ul
                className={c.grid}
                data-testid="icon-results"
                style={{ '--icon-size': `${size}px` } as CSSProperties}
              >
                {results.map((entry) => (
                  <li key={entry.n}>
                    <button
                      type="button"
                      className={c.tile}
                      aria-label={`Copy ${entry.n} SVG`}
                      data-picked={chosen.includes(entry.n) || undefined}
                      onClick={() => void copyIcon(entry)}
                    >
                      <span
                        className={c.glyph}
                        aria-hidden="true"
                        dangerouslySetInnerHTML={{ __html: renderIconSvg(entry, set, renderOpts) }}
                      />
                      <span className={c.name}>{entry.n}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section className={s.section} aria-labelledby="picked-title">
          <h2 id="picked-title" className={s.sectionTitle}>
            Picked icons
          </h2>
          {chosen.length === 0 ? (
            <p className={s.help}>
              Icons you copy collect here and go into the prompt, so your AI uses the same ones.
            </p>
          ) : (
            <ul className={c.picked}>
              {chosen.map((n) => {
                const entry = byName.get(n);
                return (
                  <li key={n} className={c.pick}>
                    {entry ? (
                      <span
                        className={c.pickGlyph}
                        aria-hidden="true"
                        dangerouslySetInnerHTML={{
                          __html: renderIconSvg(entry, set, { ...renderOpts, size: 20 }),
                        }}
                      />
                    ) : null}
                    <span>{n}</span>
                    <button
                      type="button"
                      className={c.remove}
                      aria-label={`Remove ${n}`}
                      onClick={() => unpick(n)}
                    >
                      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                        <path
                          d="M4 4l8 8M12 4l-8 8"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                        />
                      </svg>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <ExportPanel
          output={output}
          name="Icons"
          extra={
            svgBundle
              ? [{ value: 'svg', label: 'SVG', code: svgBundle, language: 'svg' }]
              : undefined
          }
        />
      </div>
    </div>
  );
}
