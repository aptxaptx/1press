/**
 * Turn a system's tokens into scoped CSS custom properties for the live component preview on
 * /s/[slug] and in the editor (P6-05). Pure: no DOM, safe on server and client.
 */
import { contrastRatio } from './exports';
import { isHexColor, parseEasing, parseShadow, type SystemTokens, type TypeStep } from './systems';

export type PreviewMode = 'light' | 'dark';
export type PreviewVars = Record<`--sys-${string}`, string>;

const GENERIC_FAMILIES = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-serif',
  'ui-sans-serif',
  'ui-monospace',
  'ui-rounded',
]);

/**
 * A CSS font-family value from a stack. `aliases` maps a face name to a CSS expression that already
 * resolves to that face (for fonts the page self-hosts, e.g. Fraunces to var(--font-fraunces)).
 */
export function fontFamily(stack: string[], aliases: Record<string, string> = {}): string {
  return stack
    .map((name) => {
      const n = name.trim();
      if (aliases[n]) return aliases[n];
      if (GENERIC_FAMILIES.has(n)) return n;
      return `"${n.replace(/["\\]/g, '')}"`;
    })
    .join(', ');
}

/** The scale step closest to a target size, preferring steps that use `font`. */
export function pickStep(
  scale: Record<string, TypeStep>,
  preferred: string[],
  target: number,
  font?: string,
): TypeStep | null {
  for (const k of preferred) if (scale[k]) return scale[k]!;
  const steps = Object.values(scale);
  if (steps.length === 0) return null;
  const pool = font ? steps.filter((s) => (s.font ?? 'body') === font) : steps;
  const list = pool.length ? pool : steps;
  return list.reduce((best, s) =>
    Math.abs(s.size - target) < Math.abs(best.size - target) ? s : best,
  );
}

/** Control and card radius from named tokens, with sensible picks for unnamed scales. */
export function pickRadii(radius: Record<string, number>): {
  control: number;
  card: number;
  pill: number;
} {
  const finite = Object.values(radius)
    .filter((n) => n < 100)
    .sort((a, b) => a - b);
  const control = radius.control ?? radius.sm ?? radius.md ?? finite[0] ?? 8;
  const card = radius.card ?? radius.lg ?? radius.md ?? finite[finite.length - 1] ?? control;
  const pill = radius.pill ?? radius.full ?? control;
  return { control, card, pill };
}

/** White or the system's darkest color, whichever reads better on the accent. */
export function readableOn(bg: string, candidates: string[]): string {
  let best = '#ffffff';
  let bestRatio = isHexColor(bg) ? contrastRatio(bg, best) : 0;
  for (const c of candidates) {
    if (!isHexColor(c) || !isHexColor(bg)) continue;
    const r = contrastRatio(bg, c);
    if (r > bestRatio) {
      best = c;
      bestRatio = r;
    }
  }
  return best;
}

function pickNamed<T>(rec: Record<string, T>, names: string[]): T | undefined {
  for (const n of names) if (rec[n] !== undefined) return rec[n];
  return Object.values(rec)[0];
}

/** CSS custom properties for one mode. Every value comes from validated tokens. */
export function previewVars(
  tokens: SystemTokens,
  mode: PreviewMode,
  fontAliases: Record<string, string> = {},
): PreviewVars {
  const set = tokens.color[mode] ?? tokens.color.light;
  const other = tokens.color[mode === 'light' ? 'dark' : 'light'] ?? {};
  const color = (role: string, fallback: string) => {
    const v = set[role];
    return isHexColor(v) ? v : fallback;
  };
  const fonts = tokens.type.fonts;
  const heading = fonts.heading ?? Object.values(fonts)[0];
  const body = fonts.body ?? Object.values(fonts)[0];
  const scale = tokens.type.scale;
  const headStep = pickStep(scale, ['title', 'h2', 'heading'], 28, 'heading');
  const bodyStep = pickStep(scale, ['body', 'base', 'md'], 16, 'body');
  const smallStep = pickStep(scale, ['small', 'sm', 'caption'], 14, 'body');
  const radii = pickRadii(tokens.radius);
  const shadow = pickNamed(tokens.shadow, ['float', 'md', 'lg', 'sm']);
  const duration = pickNamed(tokens.motion.duration, ['base', 'fast', 'md']) ?? 200;
  const easing = pickNamed(tokens.motion.easing, ['out', 'standard', 'default']) ?? 'ease-out';
  const accent = color('accent', '#5b45e0');
  const ink = color('ink', mode === 'light' ? '#111111' : '#f5f5f5');
  const canvas = color('canvas', mode === 'light' ? '#ffffff' : '#111111');
  const darkest = [ink, canvas, other.ink ?? '', other.canvas ?? ''];

  return {
    '--sys-canvas': canvas,
    '--sys-surface': color('surface', canvas),
    '--sys-ink': ink,
    '--sys-muted': color('muted', ink),
    '--sys-line': color('line', ink),
    '--sys-accent': accent,
    '--sys-on-accent': readableOn(accent, darkest),
    '--sys-accent-soft': color('accent-soft', canvas),
    '--sys-success': color('success', accent),
    '--sys-warning': color('warning', accent),
    '--sys-danger': color('danger', accent),
    '--sys-font-heading': heading ? fontFamily(heading.stack, fontAliases) : 'serif',
    '--sys-font-body': body ? fontFamily(body.stack, fontAliases) : 'sans-serif',
    '--sys-weight-heading': String(headStep?.weight ?? heading?.weight ?? 500),
    '--sys-weight-body': String(body?.weight ?? 400),
    '--sys-size-heading': `${headStep?.size ?? 28}px`,
    '--sys-leading-heading': String(headStep?.lineHeight ?? 1.2),
    '--sys-size-body': `${bodyStep?.size ?? 16}px`,
    '--sys-leading-body': String(bodyStep?.lineHeight ?? 1.5),
    '--sys-size-small': `${smallStep?.size ?? 14}px`,
    '--sys-space': `${tokens.spacing.base}px`,
    '--sys-radius-control': `${radii.control}px`,
    '--sys-radius-card': `${radii.card}px`,
    '--sys-radius-pill': `${radii.pill}px`,
    '--sys-shadow': shadow && parseShadow(shadow) ? shadow : 'none',
    '--sys-duration': `${duration}ms`,
    '--sys-easing': parseEasing(easing) ? easing : 'ease-out',
  };
}
