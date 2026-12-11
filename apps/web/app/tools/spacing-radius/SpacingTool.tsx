'use client';

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Button } from '@1press/ui';
import {
  generateSpacing,
  spacingPrompt,
  type Grid,
  type MotionStyle,
  type RadiusStyle,
  type ShadowStyle,
} from '@1press/tools/spacing';
import type { ToolOutput } from '@1press/tools/types';
import { ExportPanel } from '../_components/ExportPanel';
import s from '../_components/tools.module.css';
import c from './spacing.module.css';

function Segmented<T extends string | number>({
  legend,
  name,
  value,
  options,
  onChange,
}: {
  legend: string;
  name: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className={c.fieldset}>
      <legend className={s.fieldLabel}>{legend}</legend>
      <div className={s.segmented}>
        {options.map((o) => (
          <label key={String(o.value)}>
            <input
              type="radio"
              name={name}
              value={String(o.value)}
              checked={o.value === value}
              onChange={() => onChange(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const on = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

export function SpacingTool() {
  const [grid, setGrid] = useState<Grid>(4);
  const [radiusStyle, setRadiusStyle] = useState<RadiusStyle>('soft');
  const [shadowStyle, setShadowStyle] = useState<ShadowStyle>('soft');
  const [motion, setMotion] = useState<MotionStyle>('calm');
  const [moved, setMoved] = useState(false);
  const reduced = usePrefersReducedMotion();

  const tokens = useMemo(
    () => generateSpacing({ grid, radiusStyle, shadowStyle, motion }),
    [grid, radiusStyle, shadowStyle, motion],
  );
  const output: ToolOutput = useMemo(
    () => ({
      tool: 'spacing-radius',
      tokens: { name: 'Spacing and radius', space: tokens },
      prompt: spacingPrompt(tokens),
    }),
    [tokens],
  );

  const maxSpace = Math.max(...Object.values(tokens.space));
  const easeOut = tokens.motion.easing.out ?? 'ease-out';

  return (
    <div className={s.workspace}>
      <form
        className={s.controls}
        onSubmit={(e) => e.preventDefault()}
        aria-label="Spacing settings"
      >
        <Segmented
          legend="Grid"
          name="grid"
          value={grid}
          onChange={setGrid}
          options={[
            { value: 4, label: '4px' },
            { value: 8, label: '8px' },
          ]}
        />
        <Segmented
          legend="Radius"
          name="radius"
          value={radiusStyle}
          onChange={setRadiusStyle}
          options={[
            { value: 'sharp', label: 'Sharp' },
            { value: 'soft', label: 'Soft' },
            { value: 'round', label: 'Round' },
          ]}
        />
        <Segmented
          legend="Shadow"
          name="shadow"
          value={shadowStyle}
          onChange={setShadowStyle}
          options={[
            { value: 'none', label: 'None' },
            { value: 'soft', label: 'Soft' },
            { value: 'crisp', label: 'Crisp' },
          ]}
        />
        <Segmented
          legend="Motion"
          name="motion"
          value={motion}
          onChange={setMotion}
          options={[
            { value: 'calm', label: 'Calm' },
            { value: 'snappy', label: 'Snappy' },
          ]}
        />
        <p className={s.help}>
          A {grid}px grid means every margin, padding and gap is a multiple of {grid}.
        </p>
      </form>

      <div className={s.preview}>
        <section className={s.section} aria-labelledby="space-title">
          <h2 id="space-title" className={s.sectionTitle}>
            Spacing
          </h2>
          <ol className={c.bars} data-testid="space-bars">
            {Object.entries(tokens.space).map(([name, px]) => (
              <li key={name} className={c.barRow}>
                <code className={c.token}>--{name}</code>
                <span className={c.px}>{px}px</span>
                <span className={c.barTrack}>
                  <span className={c.bar} style={{ inlineSize: `${(px / maxSpace) * 100}%` }} />
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section className={s.section} aria-labelledby="radius-title">
          <h2 id="radius-title" className={s.sectionTitle}>
            Radius
          </h2>
          <ul className={c.samples}>
            {Object.entries(tokens.radius).map(([name, px]) => (
              <li key={name} className={c.sample}>
                <span
                  className={c.radiusBox}
                  style={{ borderRadius: `${px}px` }}
                  aria-hidden="true"
                />
                <code className={c.token}>--radius-{name}</code>
                <span className={c.px}>{name === 'pill' ? 'pill' : `${px}px`}</span>
              </li>
            ))}
          </ul>
          <p className={s.help}>
            Small on tags and inputs, medium on buttons, large on cards, pill for the one primary
            action.
          </p>
        </section>

        <section className={s.section} aria-labelledby="shadow-title">
          <h2 id="shadow-title" className={s.sectionTitle}>
            Shadow
          </h2>
          <ul className={c.shadowStage}>
            {Object.entries(tokens.shadow).map(([name, value]) => (
              <li
                key={name}
                className={c.shadowCard}
                style={{ boxShadow: value, borderRadius: `${tokens.radius.lg}px` }}
              >
                <code className={c.token}>--shadow-{name}</code>
                <span className={c.px}>
                  {name === 'sm' ? 'Menus, tags' : name === 'md' ? 'Popovers, toasts' : 'Dialogs'}
                </span>
              </li>
            ))}
          </ul>
          {shadowStyle === 'none' ? (
            <p className={s.help}>
              No shadows. Floating elements separate with a border and the surface color instead.
            </p>
          ) : (
            <p className={s.help}>Use shadows only on things that float above the page.</p>
          )}
        </section>

        <section className={s.section} aria-labelledby="motion-title">
          <h2 id="motion-title" className={s.sectionTitle}>
            Motion
          </h2>
          <div className={c.motion}>
            {Object.entries(tokens.motion.durations).map(([name, ms]) => (
              <div key={name} className={c.motionRow}>
                <span className={c.motionLabel}>
                  <code className={c.token}>--duration-{name}</code>
                  <span className={c.px}>{ms}ms</span>
                </span>
                <span className={c.track}>
                  <span
                    className={c.dot}
                    style={
                      {
                        '--dot-x': moved ? '1' : '0',
                        transitionDuration: reduced ? '0ms' : `${ms}ms`,
                        transitionTimingFunction: easeOut,
                      } as CSSProperties
                    }
                  />
                </span>
              </div>
            ))}
            <div className={c.motionFoot}>
              <Button size="sm" onClick={() => setMoved((m) => !m)} data-testid="play-motion">
                Play motion
              </Button>
              <code className={c.ease}>ease-out: {easeOut}</code>
            </div>
            {reduced ? (
              <p className={s.help} role="status">
                Your system asks for reduced motion, so the dots jump instead of sliding. Your
                product should do the same.
              </p>
            ) : null}
          </div>
        </section>

        <ExportPanel output={output} name="Spacing and radius" />
      </div>
    </div>
  );
}
