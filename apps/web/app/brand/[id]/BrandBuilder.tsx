'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import k from '@/components/community/kit.module.css';
import type { BrandRow, PickOption } from '@/lib/community/brand';
import {
  generateBrandAction,
  saveBrandDraft,
  saveRefinement,
  shipBrand,
  activateBrandSystem,
} from '@/lib/community/brandActions';
import {
  BRIEF_FIELDS,
  PICKS_MAX,
  PICKS_MIN,
  briefErrors,
  buildBrand,
  colorsFromOptions,
  picksError,
  type Brand,
  type BrandPart,
  type DraftBrief,
  type Sliders,
  type Variants,
} from '@/lib/community/brandState';
import s from './builder.module.css';

type SaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'error';

interface Props {
  initial: BrandRow;
  options: PickOption[];
  formats: { id: string; label: string }[];
}

const FIELD_META: Record<
  keyof DraftBrief,
  { label: string; hint?: string; multiline?: boolean; placeholder?: string; optional?: boolean }
> = {
  name: { label: 'Product name', placeholder: 'Ledgerly' },
  whatItDoes: {
    label: 'What it does',
    hint: 'One or two sentences.',
    multiline: true,
    placeholder: 'Bookkeeping for freelancers that files itself.',
  },
  audience: { label: 'Who it is for', placeholder: 'Freelance designers and developers' },
  feel: {
    label: 'Three words for the feel',
    hint: 'Comma separated, for example: calm, precise, friendly.',
    placeholder: 'calm, precise, friendly',
  },
  avoid: {
    label: 'Competitors to avoid looking like',
    hint: 'Comma separated, up to 5. Optional.',
    placeholder: 'QuickBooks, Xero',
    optional: true,
  },
  color: {
    label: 'Brand color',
    hint: 'A hex color like #2f6f5e. Optional; otherwise it comes from your feel words and picks.',
    placeholder: '#2f6f5e',
    optional: true,
  },
};

const SLIDERS: { key: keyof Sliders; label: string; low: string; high: string }[] = [
  { key: 'warmCool', label: 'Temperature', low: 'Warm', high: 'Cool' },
  { key: 'denseAiry', label: 'Density', low: 'Dense', high: 'Airy' },
  { key: 'sharpRound', label: 'Corners', low: 'Sharp', high: 'Round' },
];

const PARTS: { part: BrandPart; label: string }[] = [
  { part: 'palette', label: 'New palette' },
  { part: 'type', label: 'New type' },
  { part: 'logo', label: 'New logos' },
  { part: 'voice', label: 'New voice' },
];

const ROLE_LABELS: [keyof Brand['palette']['roles']['light'], string][] = [
  ['canvas', 'Canvas'],
  ['surface', 'Surface'],
  ['ink', 'Ink'],
  ['muted', 'Muted'],
  ['line', 'Line'],
  ['accent', 'Accent'],
  ['accentSoft', 'Accent soft'],
  ['success', 'Success'],
  ['warning', 'Warning'],
  ['danger', 'Danger'],
];

function sliderText(v: number, low: string, high: string): string {
  const pct = Math.round(Math.abs(v) * 100);
  if (pct === 0) return 'Balanced';
  return `${pct}% ${(v < 0 ? low : high).toLowerCase()}`;
}

function saveLabel(state: SaveState): string {
  switch (state) {
    case 'pending':
      return 'Unsaved changes';
    case 'saving':
      return 'Saving';
    case 'saved':
      return 'All changes saved';
    case 'error':
      return 'Could not save. We will retry on your next change.';
    default:
      return 'Drafts save as you type';
  }
}

/** A preview of the brand's own UI in one mode, styled only from the generated tokens. */
function MiniUI({ brand, mode }: { brand: Brand; mode: 'light' | 'dark' }) {
  const r = brand.palette.roles[mode];
  const t = brand.system.tokens;
  const headingFont = t.type.fonts.heading?.stack
    .map((f) => (f.includes(' ') ? `'${f}'` : f))
    .join(', ');
  const bodyFont = t.type.fonts.body?.stack.map((f) => (f.includes(' ') ? `'${f}'` : f)).join(', ');
  const sp = t.spacing.scale;
  const style = {
    '--p-canvas': r.canvas,
    '--p-surface': r.surface,
    '--p-ink': r.ink,
    '--p-muted': r.muted,
    '--p-line': r.line,
    '--p-accent': r.accent,
    '--p-accent-soft': r.accentSoft,
    '--p-on-accent': r.onAccent,
    '--p-radius-control': `${t.radius.control}px`,
    '--p-radius-card': `${t.radius.card}px`,
    '--p-gap': `${sp['4'] ?? 16}px`,
    '--p-pad': `${sp['6'] ?? 24}px`,
    '--p-head': headingFont,
    '--p-body': bodyFont,
    '--p-head-weight': brand.type.pairing.headingWeight,
  } as CSSProperties;
  const sample = (ctx: string, fallback: string) =>
    brand.voice.samples.find((x) => x.context === ctx)?.line ?? fallback;
  return (
    <figure className={s.mini} style={style}>
      <figcaption className={k.visuallyHidden}>
        {mode === 'light' ? 'Light' : 'Dark'} mode preview
      </figcaption>
      <div className={s.miniNav}>
        <span className={s.miniLogo}>{brand.brief.name}</span>
        <span className={s.miniMuted}>{mode === 'light' ? 'Light' : 'Dark'}</span>
      </div>
      <div className={s.miniBody}>
        <p className={s.miniHeadline}>{sample('headline', brand.brief.name)}</p>
        <p className={s.miniText}>{brand.brief.whatItDoes}</p>
        <div className={s.miniCard}>
          <span className={s.miniField}>{brand.brief.audience}</span>
          <span className={s.miniTag}>{brand.brief.feel[0]}</span>
        </div>
        <div className={s.miniActions}>
          <span className={s.miniPrimary}>{sample('button', 'Get started')}</span>
          <span className={s.miniSecondary}>Learn more</span>
        </div>
      </div>
    </figure>
  );
}

export function BrandBuilder({ initial, options, formats }: Props) {
  const id = initial.id;
  const [brief, setBrief] = useState<DraftBrief>(initial.brief);
  const [pickIds, setPickIds] = useState<string[]>(initial.pickIds);
  const [variants, setVariants] = useState<Variants>(initial.variants);
  const [sliders, setSliders] = useState<Sliders>(initial.sliders);
  const [generatedAt, setGeneratedAt] = useState<string | null>(initial.generatedAt);
  const [genMs, setGenMs] = useState<number | null>(null);
  const [genErrors, setGenErrors] = useState<string[]>([]);
  const [generating, setGenerating] = useState(false);
  const [save, setSave] = useState<SaveState>('idle');
  const [refineSave, setRefineSave] = useState<SaveState>('idle');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<'all' | 'pattern' | 'system'>('all');
  const [system, setSystem] = useState(initial.system);
  const [active, setActive] = useState(initial.active);
  const [shipping, setShipping] = useState(false);
  const [shipError, setShipError] = useState<string | null>(null);
  const [activating, setActivating] = useState(false);
  const [dirtySinceShip, setDirtySinceShip] = useState(false);

  // ---------- autosave: brief and picks ----------
  const pending = useRef<{ brief?: DraftBrief; pickIds?: string[] }>({});
  const timer = useRef<number | undefined>(undefined);

  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    const payload = pending.current;
    pending.current = {};
    if (!payload.brief && !payload.pickIds) return true;
    setSave('saving');
    const r = await saveBrandDraft(id, payload);
    if (r.ok) {
      setSave(Object.keys(pending.current).length ? 'pending' : 'saved');
      return true;
    }
    pending.current = { ...payload, ...pending.current };
    setSave('error');
    return false;
  }, [id]);

  const queueSave = useCallback(
    (patch: { brief?: DraftBrief; pickIds?: string[] }, delay = 700) => {
      pending.current = { ...pending.current, ...patch };
      setSave('pending');
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), delay);
    },
    [flush],
  );

  // ---------- autosave: refinements ----------
  const refineTimer = useRef<number | undefined>(undefined);
  const queueRefine = useCallback(
    (next: { variants: Variants; sliders: Sliders }) => {
      setRefineSave('pending');
      setDirtySinceShip(true);
      window.clearTimeout(refineTimer.current);
      refineTimer.current = window.setTimeout(async () => {
        setRefineSave('saving');
        const r = await saveRefinement(id, next);
        setRefineSave(r.ok ? 'saved' : 'error');
      }, 500);
    },
    [id],
  );

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') void flush();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [flush]);

  // ---------- derived ----------
  const pickColors = useMemo(() => colorsFromOptions(pickIds, options).colors, [pickIds, options]);
  const brand = useMemo(
    () => (generatedAt ? buildBrand({ brief, pickIds, pickColors, variants, sliders }) : null),
    [generatedAt, brief, pickIds, pickColors, variants, sliders],
  );
  const errorsNow = useMemo(() => {
    const e = briefErrors(brief);
    const p = picksError(pickIds.length);
    return p ? [...e, p] : e;
  }, [brief, pickIds]);
  const visibleOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return options.filter(
      (o) =>
        (kind === 'all' || o.kind === kind) &&
        (!q || o.title.toLowerCase().includes(q) || o.subtitle.toLowerCase().includes(q)),
    );
  }, [options, query, kind]);

  // ---------- handlers ----------
  function setField(key: keyof DraftBrief, value: string) {
    const next = { ...brief, [key]: value };
    setBrief(next);
    setDirtySinceShip(true);
    queueSave({ brief: next });
  }

  function togglePick(pid: string) {
    const next = pickIds.includes(pid) ? pickIds.filter((x) => x !== pid) : [...pickIds, pid];
    if (next.length > PICKS_MAX) return;
    setPickIds(next);
    setDirtySinceShip(true);
    queueSave({ pickIds: next }, 400);
  }

  async function onGenerate() {
    setGenErrors([]);
    if (errorsNow.length) {
      setGenErrors(errorsNow);
      return;
    }
    setGenerating(true);
    const saved = await flush();
    if (!saved) {
      setGenerating(false);
      setGenErrors(['Could not save the brief. Try again.']);
      return;
    }
    const started = performance.now();
    const r = await generateBrandAction(id);
    setGenerating(false);
    if (!r.ok) {
      setGenErrors(r.errors?.length ? r.errors : [r.error]);
      return;
    }
    setVariants(r.variants);
    setSliders(r.sliders);
    setGeneratedAt(new Date().toISOString());
    setGenMs(Math.round(performance.now() - started));
    setDirtySinceShip(true);
    requestAnimationFrame(() =>
      document.getElementById('result')?.scrollIntoView({ block: 'start' }),
    );
  }

  function onSlider(key: keyof Sliders, value: number) {
    const next = { ...sliders, [key]: value };
    setSliders(next);
    queueRefine({ variants, sliders: next });
  }

  function onRegenerate(part: BrandPart) {
    const next = { ...variants, [part]: variants[part] + 1 };
    setVariants(next);
    queueRefine({ variants: next, sliders });
  }

  function onResetSliders() {
    const next = { warmCool: 0, denseAiry: 0, sharpRound: 0 };
    setSliders(next);
    queueRefine({ variants, sliders: next });
  }

  async function onShip() {
    setShipping(true);
    setShipError(null);
    await flush();
    window.clearTimeout(refineTimer.current);
    // Make sure the latest refinement is stored before the server rebuilds the system.
    const saved = await saveRefinement(id, { variants, sliders });
    const r = saved.ok ? await shipBrand(id) : saved;
    setShipping(false);
    if (!r.ok) {
      setShipError(r.error);
      return;
    }
    setRefineSave('saved');
    setSystem({ id: r.systemId, slug: r.slug, name: brand?.system.name ?? '', version: r.version });
    setActive(r.active);
    setDirtySinceShip(false);
  }

  async function onUseInAI() {
    setActivating(true);
    const r = await activateBrandSystem(id);
    setActivating(false);
    if (r.ok) setActive(true);
    else setShipError(r.error);
  }

  const pickedCount = pickIds.length;
  const step = !generatedAt ? (errorsNow.length ? 1 : 3) : system ? 5 : 4;

  return (
    <div className={`${k.page} ${s.page}`}>
      <header className={s.head}>
        <div>
          <p className={k.muted}>
            <Link href="/brand">Brand builder</Link>
          </p>
          <h1 className={k.title}>{brief.name.trim() || 'New brand'}</h1>
        </div>
        <p className={s.saveState} role="status" aria-live="polite" data-state={save}>
          <span className={s.saveDot} aria-hidden="true" />
          {saveLabel(save)}
        </p>
      </header>

      <nav aria-label="Steps" className={s.stepper}>
        <ol>
          {['Brief', 'Taste picks', 'Generate', 'Refine', 'Ship'].map((label, i) => (
            <li key={label} aria-current={step === i + 1 ? 'step' : undefined}>
              <a href={`#step-${i + 1}`}>
                <span aria-hidden="true">{i + 1}</span>
                {label}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      {/* Step 1: brief */}
      <section id="step-1" className={s.section} aria-labelledby="brief-h">
        <h2 id="brief-h" className={k.h2}>
          1. Brief
        </h2>
        <div className={s.briefGrid}>
          {BRIEF_FIELDS.map((key) => {
            const meta = FIELD_META[key];
            const fid = `brief-${key}`;
            return (
              <div key={key} className={`${k.field} ${meta.multiline ? s.wide : ''}`}>
                <label htmlFor={fid} className={k.label}>
                  {meta.label}
                  {meta.optional ? <span className={k.muted}> (optional)</span> : null}
                </label>
                {meta.multiline ? (
                  <textarea
                    id={fid}
                    className={k.input}
                    value={brief[key]}
                    placeholder={meta.placeholder}
                    rows={3}
                    aria-describedby={meta.hint ? `${fid}-hint` : undefined}
                    onChange={(e) => setField(key, e.target.value)}
                  />
                ) : (
                  <div className={key === 'color' ? s.colorRow : undefined}>
                    <input
                      id={fid}
                      className={k.input}
                      value={brief[key]}
                      placeholder={meta.placeholder}
                      autoComplete="off"
                      spellCheck={key !== 'color'}
                      aria-describedby={meta.hint ? `${fid}-hint` : undefined}
                      onChange={(e) => setField(key, e.target.value)}
                    />
                    {key === 'color' && /^#[0-9a-f]{6}$/i.test(brief.color.trim()) ? (
                      <span
                        className={s.colorChip}
                        style={{ background: brief.color.trim() }}
                        aria-hidden="true"
                      />
                    ) : null}
                  </div>
                )}
                {meta.hint ? (
                  <p id={`${fid}-hint`} className={k.hint}>
                    {meta.hint}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* Step 2: taste picks */}
      <section id="step-2" className={s.section} aria-labelledby="picks-h">
        <div className={s.sectionHead}>
          <h2 id="picks-h" className={k.h2}>
            2. Taste picks
          </h2>
          <p className={k.muted} aria-live="polite">
            {pickedCount} of {PICKS_MIN} to {PICKS_MAX} picked
          </p>
        </div>
        <p className={k.muted}>
          Choose the patterns and design systems you love. Their colors steer your palette.
        </p>
        <div className={s.pickTools}>
          <label htmlFor="pick-search" className={k.visuallyHidden}>
            Search patterns and systems
          </label>
          <input
            id="pick-search"
            type="search"
            className={`${k.input} ${s.search}`}
            placeholder="Search patterns and systems"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className={s.segmented} role="group" aria-label="Show">
            {(['all', 'pattern', 'system'] as const).map((v) => (
              <button key={v} type="button" aria-pressed={kind === v} onClick={() => setKind(v)}>
                {v === 'all' ? 'All' : v === 'pattern' ? 'Patterns' : 'Systems'}
              </button>
            ))}
          </div>
        </div>
        {visibleOptions.length ? (
          <ul className={s.picks}>
            {visibleOptions.map((o) => {
              const checked = pickIds.includes(o.id);
              const disabled = !checked && pickedCount >= PICKS_MAX;
              return (
                <li key={o.id}>
                  <label className={s.pick} data-checked={checked} data-disabled={disabled}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabled}
                      onChange={() => togglePick(o.id)}
                    />
                    <span className={s.pickArt} aria-hidden="true">
                      {o.imageUrl ? (
                        <img src={o.imageUrl} alt="" loading="lazy" />
                      ) : (
                        <span className={s.pickSwatches}>
                          {(o.colors.length ? o.colors : ['var(--surface-sunk)'])
                            .slice(0, 5)
                            .map((c, i) => (
                              <span key={i} style={{ background: c }} />
                            ))}
                        </span>
                      )}
                    </span>
                    <span className={s.pickText}>
                      <span className={s.pickTitle}>{o.title}</span>
                      <span className={k.small + ' ' + k.muted}>{o.subtitle}</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={k.notice}>
            {options.length
              ? 'Nothing matches that search.'
              : 'No published patterns or systems yet. Check back once the library has some.'}
          </p>
        )}
      </section>

      {/* Step 3: generate */}
      <section id="step-3" className={s.section} aria-labelledby="gen-h">
        <h2 id="gen-h" className={k.h2}>
          3. Generate
        </h2>
        <p className={k.muted}>
          Palette, type pairing, logo concepts, voice guidelines and a full design system, made from
          your brief and picks. It takes a moment.
        </p>
        <div className={k.row}>
          <button
            type="button"
            className={generatedAt ? k.buttonSecondary : k.button}
            onClick={onGenerate}
            disabled={generating}
            aria-describedby={genErrors.length ? 'gen-errors' : undefined}
          >
            {generating
              ? 'Generating'
              : generatedAt
                ? 'Generate again from scratch'
                : 'Generate brand'}
          </button>
          {genMs !== null ? (
            <span className={k.muted} role="status">
              Generated in {genMs < 1000 ? `${genMs} ms` : `${(genMs / 1000).toFixed(1)} s`}.
            </span>
          ) : null}
        </div>
        {genErrors.length ? (
          <ul id="gen-errors" className={s.errors} role="alert">
            {genErrors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        ) : null}
      </section>

      {generatedAt && !brand ? (
        <p className={k.notice}>Finish the brief to see the brand again: {errorsNow.join(' ')}</p>
      ) : null}

      {brand ? (
        <>
          {/* Step 4: refine and preview */}
          <section id="step-4" className={s.section} aria-labelledby="refine-h">
            <div id="result" className={s.sectionHead}>
              <h2 id="refine-h" className={k.h2}>
                4. Refine
              </h2>
              <p className={s.saveState} role="status" aria-live="polite" data-state={refineSave}>
                <span className={s.saveDot} aria-hidden="true" />
                {refineSave === 'idle' ? 'Changes preview live' : saveLabel(refineSave)}
              </p>
            </div>
            <div className={s.refineLayout}>
              <div className={s.controls}>
                {SLIDERS.map((sl) => {
                  const v = sliders[sl.key];
                  return (
                    <div key={sl.key} className={s.slider}>
                      <label htmlFor={`sl-${sl.key}`} className={k.label}>
                        {sl.label}
                      </label>
                      <input
                        id={`sl-${sl.key}`}
                        type="range"
                        min={-100}
                        max={100}
                        step={5}
                        value={Math.round(v * 100)}
                        aria-valuetext={sliderText(v, sl.low, sl.high)}
                        onChange={(e) => onSlider(sl.key, Number(e.target.value) / 100)}
                      />
                      <div className={s.sliderEnds} aria-hidden="true">
                        <span>{sl.low}</span>
                        <span>{sl.high}</span>
                      </div>
                    </div>
                  );
                })}
                <button type="button" className={k.buttonGhost} onClick={onResetSliders}>
                  Reset sliders
                </button>
                <div className={s.regen} role="group" aria-label="Regenerate one part">
                  <p className={k.label}>Regenerate a part</p>
                  <div className={s.regenButtons}>
                    {PARTS.map((p) => (
                      <button
                        key={p.part}
                        type="button"
                        className={k.buttonSecondary}
                        onClick={() => onRegenerate(p.part)}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className={s.previews}>
                <div className={s.miniPair}>
                  <MiniUI brand={brand} mode="light" />
                  <MiniUI brand={brand} mode="dark" />
                </div>
              </div>
            </div>

            <div className={s.parts}>
              <article className={`${k.card} ${s.cardTop}`} aria-labelledby="pal-h">
                <h3 id="pal-h" className={s.partTitle}>
                  Palette
                </h3>
                {(['light', 'dark'] as const).map((mode) => (
                  <div key={mode}>
                    <p className={k.small + ' ' + k.muted}>{mode === 'light' ? 'Light' : 'Dark'}</p>
                    <ul className={s.roles}>
                      {ROLE_LABELS.map(([role, label]) => (
                        <li key={role}>
                          <span
                            className={s.roleChip}
                            style={{ background: brand.palette.roles[mode][role] }}
                            aria-hidden="true"
                          />
                          <span className={s.roleName}>{label}</span>
                          <code className={s.hex}>{brand.palette.roles[mode][role]}</code>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                <div className={s.ramp} aria-label="Brand ramp" role="img">
                  {Object.entries(brand.palette.brand.light).map(([step, hex]) => (
                    <span key={step} style={{ background: hex }} title={`${step} ${hex}`} />
                  ))}
                </div>
                <p className={k.small + ' ' + k.muted}>
                  Every text pair passes 4.5:1 in both modes (lowest{' '}
                  {Math.min(...brand.palette.checks.map((c) => c.ratio)).toFixed(1)}:1).
                </p>
              </article>

              <article className={`${k.card} ${s.cardTop}`} aria-labelledby="type-h">
                <h3 id="type-h" className={s.partTitle}>
                  Type
                </h3>
                <p
                  className={s.typeSample}
                  style={{
                    fontFamily: `'${brand.type.pairing.heading}', ${brand.type.pairing.headingFallback}`,
                    fontWeight: brand.type.pairing.headingWeight,
                  }}
                >
                  {brand.brief.name}
                </p>
                <p
                  style={{
                    fontFamily: `'${brand.type.pairing.body}', ${brand.type.pairing.bodyFallback}`,
                  }}
                >
                  {brand.brief.whatItDoes}
                </p>
                <dl className={s.defs}>
                  <dt>Headings</dt>
                  <dd>
                    {brand.type.pairing.heading} {brand.type.pairing.headingWeight}
                  </dd>
                  <dt>Body</dt>
                  <dd>
                    {brand.type.pairing.body} {brand.type.pairing.bodyWeight}
                  </dd>
                  <dt>Code</dt>
                  <dd>{brand.type.pairing.mono}</dd>
                  <dt>Scale</dt>
                  <dd>
                    {brand.type.scale.map((x) => x.size).join(', ')} px (ratio {brand.type.ratio})
                  </dd>
                </dl>
                <p className={k.small + ' ' + k.muted}>{brand.type.pairing.note}</p>
              </article>

              <article className={`${k.card} ${s.wideCard} ${s.cardTop}`} aria-labelledby="logo-h">
                <h3 id="logo-h" className={s.partTitle}>
                  Logo concepts
                </h3>
                <p className={k.small + ' ' + k.muted}>
                  Monochrome first. They take any single color.
                </p>
                <ul className={s.logos}>
                  {brand.logos.map((l) => (
                    <li key={l.id} className={s.logo}>
                      <span
                        className={s.logoArt}
                        // Generated by our own code with escaped text; no external refs or scripts.
                        dangerouslySetInnerHTML={{ __html: l.svg }}
                      />
                      <span className={k.small}>{l.label}</span>
                    </li>
                  ))}
                </ul>
              </article>

              <article className={`${k.card} ${s.wideCard} ${s.cardTop}`} aria-labelledby="voice-h">
                <h3 id="voice-h" className={s.partTitle}>
                  Voice
                </h3>
                <p>{brand.voice.summary}</p>
                <ul className={s.principles}>
                  {brand.voice.principles.map((p) => (
                    <li key={p.title}>
                      <strong>{p.title}.</strong> {p.detail}
                    </li>
                  ))}
                </ul>
                <div className={s.voiceCols}>
                  <div>
                    <p className={k.label}>Say</p>
                    <p className={k.muted}>{brand.voice.do.join(', ')}</p>
                  </div>
                  <div>
                    <p className={k.label}>Avoid</p>
                    <p className={k.muted}>{brand.voice.dont.join(', ')}</p>
                  </div>
                </div>
                <dl className={s.defs}>
                  {brand.voice.samples.map((x) => (
                    <div key={x.context} className={s.defRow}>
                      <dt>{x.context}</dt>
                      <dd>{x.line}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            </div>
          </section>

          {/* Step 5: ship */}
          <section id="step-5" className={s.section} aria-labelledby="ship-h">
            <h2 id="ship-h" className={k.h2}>
              5. Ship
            </h2>
            <p className={k.muted}>
              Save the brand as a private design system in your workspace. Ship again after refining
              to publish a new version.
            </p>
            <div className={k.row}>
              <button
                type="button"
                className={system && !dirtySinceShip ? k.buttonSecondary : k.button}
                onClick={onShip}
                disabled={shipping}
              >
                {shipping
                  ? 'Saving the system'
                  : system
                    ? 'Ship a new version'
                    : 'Save as design system'}
              </button>
              {system ? (
                <span role="status" className={k.muted}>
                  Saved as {system.name || brand.system.name} v{system.version ?? 1} (private).
                  {dirtySinceShip ? ' You have changes since then.' : ''}
                </span>
              ) : null}
            </div>
            {shipError ? (
              <p className={k.error} role="alert">
                {shipError}
              </p>
            ) : null}

            <div className={s.shipGrid}>
              <article className={`${k.card} ${s.cardTop}`} aria-labelledby="ai-h">
                <h3 id="ai-h" className={s.partTitle}>
                  Use in my AI
                </h3>
                <p className={k.muted}>
                  Make this your active system. Claude, ChatGPT and Cursor get it from the 1press
                  MCP with <code>get_my_system</code>, so every new screen follows the brand.
                </p>
                {active ? (
                  <p className={`${k.pill} ${s.selfStart}`} role="status">
                    Active in your AI
                  </p>
                ) : (
                  <button
                    type="button"
                    className={`${system ? k.button : k.buttonSecondary} ${s.selfStart}`}
                    onClick={onUseInAI}
                    disabled={!system || activating}
                  >
                    {activating ? 'Setting it up' : 'Use in my AI'}
                  </button>
                )}
                {!system ? (
                  <p className={k.hint}>Save it as a design system first.</p>
                ) : (
                  <Link href="/docs/mcp">Install the MCP</Link>
                )}
              </article>

              <article className={`${k.card} ${s.cardTop}`} aria-labelledby="files-h">
                <h3 id="files-h" className={s.partTitle}>
                  Brand files
                </h3>
                <a
                  className={`${k.buttonSecondary} ${s.selfStart}`}
                  href={`/brand/${id}/sheet.pdf`}
                  download
                >
                  Download brand sheet (PDF)
                </a>
                <ul className={s.fileList}>
                  {brand.logos.map((l) => (
                    <li key={l.id}>
                      <a href={`/brand/${id}/logo/${l.id}.svg`} download>
                        {l.label} (SVG)
                      </a>
                    </li>
                  ))}
                </ul>
              </article>

              <article className={`${k.card} ${s.cardTop}`} aria-labelledby="exp-h">
                <h3 id="exp-h" className={s.partTitle}>
                  Exports
                </h3>
                <p className={k.small + ' ' + k.muted}>
                  Your latest refinements in every format, each with a credit line.
                </p>
                <ul className={s.fileList}>
                  {formats.map((f) => (
                    <li key={f.id}>
                      <a href={`/brand/${id}/export/${f.id}`} download>
                        {f.label}
                      </a>
                    </li>
                  ))}
                </ul>
                {system ? <Link href={`/s/${system.slug}`}>Open the system page</Link> : null}
              </article>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
