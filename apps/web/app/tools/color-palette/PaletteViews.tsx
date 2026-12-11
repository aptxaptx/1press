import type { CSSProperties, ReactNode } from 'react';
import { Table, Tag } from '@1press/ui';
import { contrastRatio } from '@1press/taste/color';
import { contrastGrid } from '@1press/tools/palette';
import { RAMP_STEPS } from '@1press/tools/types';
import type { ColorTokens, Ramp, ThemeColors } from '@1press/tools/types';
import s from '../_components/tools.module.css';
import p from './palette.module.css';

const WHITE = '#ffffff';
const INK = '#1c1b3a';

/** White or ink, whichever reads better on the swatch. */
export function labelColor(bg: string): string {
  const best = contrastRatio(WHITE, bg) >= contrastRatio(INK, bg) ? WHITE : INK;
  if (contrastRatio(best, bg) >= 4.5) return best;
  // Mid tones: pure black or white always reaches at least 4.58:1.
  return contrastRatio(WHITE, bg) >= contrastRatio('#000000', bg) ? WHITE : '#000000';
}

const RAMP_NAMES: { key: keyof ColorTokens['ramps']; label: string }[] = [
  { key: 'brand', label: 'Brand' },
  { key: 'neutral', label: 'Neutral' },
  { key: 'success', label: 'Success' },
  { key: 'warning', label: 'Warning' },
  { key: 'danger', label: 'Danger' },
];

function RampRow({ label, ramp, brandHex }: { label: string; ramp: Ramp; brandHex?: string }) {
  return (
    <div className={p.rampRow}>
      <h3 className={p.rampName}>{label}</h3>
      <ol className={p.ramp} aria-label={`${label} ramp`}>
        {RAMP_STEPS.map((step) => {
          const hex = ramp[step];
          return (
            <li key={step} className={p.swatch} style={{ background: hex, color: labelColor(hex) }}>
              <span className={p.step}>
                {step}
                {brandHex && hex === brandHex ? <span className={p.mark}> brand</span> : null}
              </span>
              <span className={p.hex}>{hex}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Brand, neutral and semantic ramps as rows of labeled swatches. */
export function RampRows({ tokens }: { tokens: ColorTokens }) {
  return (
    <div className={p.ramps}>
      {RAMP_NAMES.map((r) => (
        <RampRow
          key={r.key}
          label={r.label}
          ramp={tokens.ramps[r.key]}
          brandHex={r.key === 'brand' ? tokens.brand : undefined}
        />
      ))}
    </div>
  );
}

/** Theme colors as CSS custom properties for a preview wrapper. */
export function themeVars(t: ThemeColors): CSSProperties {
  return {
    '--p-canvas': t.canvas,
    '--p-surface': t.surface,
    '--p-ink': t.ink,
    '--p-muted': t.muted,
    '--p-line': t.line,
    '--p-accent': t.accent,
    '--p-accent-soft': t.accentSoft,
    '--p-on-accent': t.onAccent,
    '--p-success': t.success,
    '--p-warning': t.warning,
    '--p-danger': t.danger,
  } as CSSProperties;
}

/** A small real-looking settings card drawn with one theme. */
export function ThemeCard({
  label,
  theme,
  style,
  children,
}: {
  label: string;
  theme: ThemeColors;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  return (
    <figure className={p.theme} style={{ ...themeVars(theme), ...style }}>
      <figcaption className={p.themeLabel}>{label}</figcaption>
      <div className={p.card}>
        <div className={p.cardHead}>
          <h3 className={p.cardTitle}>Team plan</h3>
          <span className={p.badge} data-tone="success">
            Active
          </span>
        </div>
        <p className={p.cardBody}>
          Your next invoice is $48 on 1 March. You can change seats at any time.
        </p>
        <p className={p.cardMuted}>5 of 8 seats used</p>
        <div className={p.badges}>
          <span className={p.badge} data-tone="success">
            Paid
          </span>
          <span className={p.badge} data-tone="warning">
            Card expires soon
          </span>
          <span className={p.badge} data-tone="danger">
            1 failed charge
          </span>
        </div>
        <div className={p.cardActions}>
          <span className={p.primary}>Upgrade plan</span>
          <span className={p.link}>View invoices</span>
        </div>
        {children}
      </div>
    </figure>
  );
}

/** Light and dark previews side by side. */
export function ThemePreviews({ tokens }: { tokens: ColorTokens }) {
  return (
    <div className={p.themes}>
      <ThemeCard label="Light" theme={tokens.light} />
      <ThemeCard label="Dark" theme={tokens.dark} />
    </div>
  );
}

const KEY_PAIRS: [fg: keyof ThemeColors, bg: keyof ThemeColors, label: string][] = [
  ['ink', 'canvas', 'Text on canvas'],
  ['ink', 'surface', 'Text on surface'],
  ['muted', 'canvas', 'Muted on canvas'],
  ['muted', 'surface', 'Muted on surface'],
  ['accent', 'canvas', 'Accent on canvas'],
  ['accent', 'surface', 'Accent on surface'],
  ['onAccent', 'accent', 'Button text on accent'],
  ['success', 'surface', 'Success on surface'],
  ['warning', 'surface', 'Warning on surface'],
  ['danger', 'surface', 'Danger on surface'],
];

function Level({ ratio }: { ratio: number }) {
  if (ratio >= 7) return <Tag tone="success">AAA</Tag>;
  if (ratio >= 4.5) return <Tag tone="success">AA</Tag>;
  if (ratio >= 3) return <Tag tone="warning">Large only</Tag>;
  return <Tag tone="danger">Fail</Tag>;
}

function RatioCell({
  theme,
  fg,
  bg,
}: {
  theme: ThemeColors;
  fg: keyof ThemeColors;
  bg: keyof ThemeColors;
}) {
  const pair = contrastGrid({ fg: theme[fg], bg: theme[bg] }).find((x) => x.fg === 'fg');
  const ratio = pair?.ratio ?? 1;
  return (
    <span className={p.ratioCell}>
      <span
        className={p.pairChip}
        style={{ background: theme[bg], color: theme[fg] }}
        aria-hidden="true"
      >
        Aa
      </span>
      <span className={p.ratio}>{ratio.toFixed(2)}:1</span>
      <Level ratio={ratio} />
    </span>
  );
}

/** Contrast for the pairs a UI actually uses, in both themes. */
export function ContrastTable({ tokens }: { tokens: ColorTokens }) {
  return (
    <section className={s.section} aria-labelledby="contrast-title">
      <h2 id="contrast-title" className={s.sectionTitle}>
        Contrast
      </h2>
      <p className={s.help}>
        Body text needs 4.5:1 for AA and 7:1 for AAA. Large text and icons need 3:1.
      </p>
      <Table
        caption="Contrast of key color pairs"
        head={['Pair', 'Light', 'Dark']}
        rows={KEY_PAIRS.map(([fg, bg, label]) => [
          label,
          <RatioCell key="l" theme={tokens.light} fg={fg} bg={bg} />,
          <RatioCell key="d" theme={tokens.dark} fg={fg} bg={bg} />,
        ])}
      />
    </section>
  );
}
