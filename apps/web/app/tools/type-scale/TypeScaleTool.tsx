'use client';

import { useEffect, useId, useMemo, useState, type CSSProperties } from 'react';
import {
  FONT_PAIRS,
  RATIOS,
  generateTypeScale,
  typeAdvice,
  typePrompt,
} from '@1press/tools/typescale';
import type { ToolOutput, TypeStep } from '@1press/tools/types';
import { ExportPanel } from '../_components/ExportPanel';
import s from '../_components/tools.module.css';
import t from './typescale.module.css';
import { ensureStylesheets, fontStack, googleFontHrefs } from './fonts';

const BASES = [14, 15, 16, 17, 18, 20];
const STEP_COUNTS = [4, 5, 6, 7, 8];

const SAMPLES: Record<string, string> = {
  caption: 'Updated 2 minutes ago by Mara',
  body: 'Good type does its work quietly and lets the content lead.',
  lead: 'A clear scale makes every screen easier to read.',
};

function isHeading(step: TypeStep): boolean {
  return step.use.startsWith('h');
}

export function TypeScaleTool() {
  const ids = { pair: useId(), base: useId(), ratio: useId(), steps: useId() };
  const [pairId, setPairId] = useState('fraunces-bricolage');
  const [base, setBase] = useState(16);
  const [ratio, setRatio] = useState(1.25);
  const [count, setCount] = useState(6);

  const pair = FONT_PAIRS.find((p) => p.id === pairId) ?? FONT_PAIRS[0]!;
  const tokens = useMemo(
    () => generateTypeScale({ pair: pairId, base, ratio, steps: count }),
    [pairId, base, ratio, count],
  );
  const advice = useMemo(() => typeAdvice(tokens), [tokens]);

  useEffect(() => {
    ensureStylesheets(googleFontHrefs(pair));
  }, [pair]);

  const output: ToolOutput = useMemo(
    () => ({
      tool: 'type-scale',
      tokens: { name: 'Type scale', type: tokens },
      prompt: typePrompt(tokens),
    }),
    [tokens],
  );

  const vars = {
    '--ts-head': fontStack(tokens.headFamily),
    '--ts-body': fontStack(tokens.bodyFamily),
    '--ts-mono': fontStack(tokens.monoFamily),
    '--ts-head-weight': tokens.headWeight,
    '--ts-strong': tokens.strongWeight,
  } as CSSProperties;

  const steps = tokens.steps;
  const byUse = (use: string): TypeStep | undefined => steps.find((x) => x.use === use);
  const heads = steps.filter(isHeading).reverse(); // largest first
  const fit = (step: TypeStep | undefined): CSSProperties =>
    step ? { fontSize: `${step.size}px`, lineHeight: step.lineHeight } : {};
  const caption = byUse('caption');
  const body = byUse('body');
  const lead = byUse('lead') ?? body;
  // Real UI never reaches for the very top size in a card; use the second heading when there is one.
  const title = heads[1] ?? heads[0] ?? lead;
  const subtitle = heads[heads.length - 1] ?? lead;

  return (
    <div className={s.workspace}>
      <form
        className={s.controls}
        onSubmit={(e) => e.preventDefault()}
        aria-label="Type scale settings"
      >
        <div className={s.field}>
          <label className={s.fieldLabel} htmlFor={ids.pair}>
            Font pair
          </label>
          <select
            id={ids.pair}
            className={s.select}
            value={pairId}
            onChange={(e) => setPairId(e.target.value)}
          >
            {FONT_PAIRS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.head === p.body ? p.head : `${p.head} and ${p.body}`}
              </option>
            ))}
          </select>
          <p className={s.help}>{pair.note}</p>
        </div>
        <div className={s.field}>
          <label className={s.fieldLabel} htmlFor={ids.base}>
            Body size
          </label>
          <select
            id={ids.base}
            className={s.select}
            value={base}
            onChange={(e) => setBase(Number(e.target.value))}
          >
            {BASES.map((b) => (
              <option key={b} value={b}>
                {b}px
              </option>
            ))}
          </select>
        </div>
        <div className={s.field}>
          <label className={s.fieldLabel} htmlFor={ids.ratio}>
            Ratio
          </label>
          <select
            id={ids.ratio}
            className={s.select}
            value={ratio}
            onChange={(e) => setRatio(Number(e.target.value))}
          >
            {RATIOS.map((r) => (
              <option key={r.id} value={r.value}>
                {r.label} ({r.value})
              </option>
            ))}
          </select>
        </div>
        <div className={s.field}>
          <label className={s.fieldLabel} htmlFor={ids.steps}>
            Sizes
          </label>
          <select
            id={ids.steps}
            className={s.select}
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
          >
            {STEP_COUNTS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
      </form>

      <div className={s.preview} style={vars}>
        {advice.length > 0 ? (
          <section className={t.advice} aria-labelledby="advice-title">
            <h2 id="advice-title" className={t.adviceTitle}>
              Worth a second look
            </h2>
            <ul className={t.adviceList}>
              {advice.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className={s.section} aria-labelledby="scale-title">
          <h2 id="scale-title" className={s.sectionTitle}>
            The scale
          </h2>
          <p className={s.help}>
            {tokens.headFamily} {tokens.headWeight} for headings, {tokens.bodyFamily}{' '}
            {tokens.bodyWeight} for text.
          </p>
          <ol className={t.rows} data-testid="type-rows">
            {[...steps].reverse().map((step) => (
              <li key={step.name} className={t.row}>
                <div className={t.meta}>
                  <code className={t.token}>--{step.name}</code>
                  <span className={t.spec}>
                    {step.size}px / {step.lineHeight} · {step.use}
                  </span>
                </div>
                <p
                  className={isHeading(step) ? t.sampleHead : t.sampleBody}
                  style={{ fontSize: `${step.size}px`, lineHeight: step.lineHeight }}
                >
                  {isHeading(step) ? 'Make it look great' : (SAMPLES[step.use] ?? SAMPLES.body)}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section className={s.section} aria-labelledby="ui-title">
          <h2 id="ui-title" className={s.sectionTitle}>
            On real UI
          </h2>
          <div
            className={t.stage}
            role="group"
            aria-label="Preview of the scale on a settings page and an article"
          >
            <article className={t.article}>
              <h3 className={t.uiHead} style={fit(title)}>
                Why restraint wins
              </h3>
              <p className={t.uiMuted} style={fit(caption)}>
                Mara Lind · 4 min read
              </p>
              <p className={t.uiText} style={fit(lead)}>
                The best interfaces use fewer sizes than you think.
              </p>
              <p className={t.uiText} style={fit(body)}>
                Four sizes and two weights carry most screens. Hierarchy comes from contrast between
                them, not from adding more. Pick a ratio, keep to it, and let the words do the rest.
              </p>
              <pre className={t.uiCode} style={fit(caption)}>
                <code>font-size: var(--{body?.name ?? 'text-2'});</code>
              </pre>
            </article>

            <div className={t.settings}>
              <h3 className={t.uiHead} style={fit(subtitle)}>
                Notifications
              </h3>
              {[
                ['Weekly digest', 'One email on Monday with what changed.', true],
                ['Mentions', 'When someone replies to you or tags you.', true],
                ['Product news', 'New features, about once a month.', false],
              ].map(([label, desc, on]) => (
                <div key={String(label)} className={t.settingRow}>
                  <div>
                    <p className={t.uiStrong} style={fit(body)}>
                      {label}
                    </p>
                    <p className={t.uiMuted} style={fit(caption)}>
                      {desc}
                    </p>
                  </div>
                  <span className={on ? t.switchOn : t.switch} aria-hidden="true" />
                </div>
              ))}
              <span className={t.uiButton} style={fit(caption)} aria-hidden="true">
                Save changes
              </span>
            </div>
          </div>
        </section>

        <ExportPanel output={output} name="Type scale" />
      </div>
    </div>
  );
}
