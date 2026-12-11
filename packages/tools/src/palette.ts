/**
 * Color palette tool (CLAUDE.md section 16): one brand color to full light and dark ramps,
 * tinted neutrals, semantic colors and two themes whose text pairs pass WCAG contrast.
 */
import { contrastRatio, nearestPassingColor, normalizeHex, toHex } from '@1press/taste/color';
import { RAMP_STEPS } from './types';
import type { ColorTokens, Ramp, RampStep, ThemeColors } from './types';
import { hexToOklch, oklchToHex } from './oklch';

/** OKLCH lightness target for each ramp step, light to dark. */
export const STEP_LIGHTNESS: Record<RampStep, number> = {
  '50': 0.97,
  '100': 0.93,
  '200': 0.87,
  '300': 0.79,
  '400': 0.7,
  '500': 0.61,
  '600': 0.53,
  '700': 0.46,
  '800': 0.39,
  '900': 0.32,
  '950': 0.25,
};

/** Share of the peak chroma used at each step: low near white and near black, full in the middle. */
const STEP_CHROMA: Record<RampStep, number> = {
  '50': 0.14,
  '100': 0.3,
  '200': 0.55,
  '300': 0.8,
  '400': 0.95,
  '500': 1,
  '600': 1,
  '700': 0.92,
  '800': 0.8,
  '900': 0.66,
  '950': 0.52,
};

/** Semantic hues in OKLCH degrees and their peak chroma. */
export const SEMANTIC_HUES = {
  success: { h: 150, c: 0.17 },
  warning: { h: 75, c: 0.16 },
  danger: { h: 25, c: 0.2 },
} as const;

/** Contrast requirements every generated theme meets. */
export const THEME_TARGETS = {
  ink: 7,
  muted: 4.5,
  accent: 4.5,
  onAccent: 4.5,
  semantic: 4.5,
} as const;

/** Build a ramp on the fixed lightness ladder for one hue and peak chroma. */
export function buildRamp(hue: number, peakChroma: number): Ramp {
  const out = {} as Ramp;
  for (const step of RAMP_STEPS) {
    out[step] = oklchToHex({ l: STEP_LIGHTNESS[step], c: peakChroma * STEP_CHROMA[step], h: hue });
  }
  return out;
}

/** The ramp step whose target lightness is closest to l. */
export function nearestStep(l: number): RampStep {
  let best: RampStep = '500';
  let bestD = Infinity;
  for (const step of RAMP_STEPS) {
    const d = Math.abs(STEP_LIGHTNESS[step] - l);
    if (d < bestD) {
      bestD = d;
      best = step;
    }
  }
  return best;
}

/** Brand ramp with the exact input color snapped into the step nearest its lightness. */
export function brandRamp(brandHex: string): { ramp: Ramp; step: RampStep } {
  const hex = requireHex(brandHex);
  const { l, c, h } = hexToOklch(hex);
  const step = nearestStep(l);
  // Scale the peak so the input's own chroma sits on the curve at its step; gamut mapping
  // trims whatever sRGB cannot show.
  const ramp = buildRamp(h, Math.min(0.37, c / STEP_CHROMA[step]));
  ramp[step] = hex;
  return { ramp, step };
}

function requireHex(input: string): string {
  const hex = normalizeHex(input);
  if (!hex) throw new Error(`Not a color: ${input}`);
  return hex;
}

/** Lowest contrast of fg against any of the backgrounds. */
function minContrast(fg: string, bgs: string[]): number {
  return Math.min(...bgs.map((b) => contrastRatio(fg, b)));
}

/**
 * Return fg unchanged if it reaches target on every background, otherwise the nearest color
 * that does (lightness moved as little as possible), with black or white as the last resort.
 */
export function ensureContrast(fg: string, bgs: string[], target: number): string {
  let cur = fg;
  for (let i = 0; i < 6; i++) {
    if (minContrast(cur, bgs) >= target) return cur;
    let worst = bgs[0] ?? '#ffffff';
    for (const b of bgs) if (contrastRatio(cur, b) < contrastRatio(cur, worst)) worst = b;
    cur = toHex(nearestPassingColor(cur, worst, target));
  }
  if (minContrast(cur, bgs) >= target) return cur;
  return minContrast('#000000', bgs) >= minContrast('#ffffff', bgs) ? '#000000' : '#ffffff';
}

/**
 * Walk a ramp from a starting step toward darker (dir 1) or lighter (dir -1) steps and return
 * the first step color that reaches target on every background. Falls back to ensureContrast.
 */
function pickStep(ramp: Ramp, start: RampStep, dir: 1 | -1, bgs: string[], target: number): string {
  let i = RAMP_STEPS.indexOf(start);
  while (i >= 0 && i < RAMP_STEPS.length) {
    const step = RAMP_STEPS[i];
    if (step) {
      const hex = ramp[step];
      if (minContrast(hex, bgs) >= target) return hex;
    }
    i += dir;
  }
  return ensureContrast(ramp[start], bgs, target);
}

/** White or a near-black text color for use on top of the accent, whichever reaches 4.5:1. */
function pickOnAccent(accent: string, nearBlack: string): string {
  if (contrastRatio('#ffffff', accent) >= THEME_TARGETS.onAccent) return '#ffffff';
  if (contrastRatio(nearBlack, accent) >= THEME_TARGETS.onAccent) return nearBlack;
  return contrastRatio('#000000', accent) >= contrastRatio('#ffffff', accent)
    ? '#000000'
    : '#ffffff';
}

export interface PaletteOptions {
  /** Chroma of the neutral ramp tint, 0 for pure grays. Default 0.012. */
  neutralTint?: number;
}

/** Generate brand, neutral and semantic ramps plus light and dark themes from one brand color. */
export function generatePalette(brandHex: string, opts: PaletteOptions = {}): ColorTokens {
  const brand = requireHex(brandHex);
  const { c: brandC, h: brandH } = hexToOklch(brand);
  const { ramp: brandR, step: brandStep } = brandRamp(brand);

  // Grays get no tint: a hueless brand has no hue worth echoing.
  const tintBase = opts.neutralTint ?? 0.012;
  const tint = Math.max(0, tintBase) * Math.min(1, brandC / 0.04);
  // Neutral chroma stays flat rather than eased, so light grays stay visibly tinted.
  const neutral = {} as Ramp;
  for (const step of RAMP_STEPS) {
    neutral[step] = oklchToHex({ l: STEP_LIGHTNESS[step], c: tint, h: brandH });
  }

  const success = buildRamp(SEMANTIC_HUES.success.h, SEMANTIC_HUES.success.c);
  const warning = buildRamp(SEMANTIC_HUES.warning.h, SEMANTIC_HUES.warning.c);
  const danger = buildRamp(SEMANTIC_HUES.danger.h, SEMANTIC_HUES.danger.c);

  const light = buildLightTheme(
    brandR,
    brandStep,
    neutral,
    { success, warning, danger },
    brandC,
    brandH,
  );
  const dark = buildDarkTheme(
    brandR,
    brandStep,
    neutral,
    { success, warning, danger },
    brandC,
    brandH,
    tint,
  );

  return {
    brand,
    ramps: { brand: brandR, neutral, success, warning, danger },
    light,
    dark,
  };
}

interface SemanticRamps {
  success: Ramp;
  warning: Ramp;
  danger: Ramp;
}

function buildLightTheme(
  brandR: Ramp,
  brandStep: RampStep,
  neutral: Ramp,
  sem: SemanticRamps,
  brandC: number,
  brandH: number,
): ThemeColors {
  const canvas = neutral['50'];
  const surface = '#ffffff';
  const bgs = [canvas, surface];
  const ink = ensureContrast(neutral['950'], bgs, THEME_TARGETS.ink);
  const muted = ensureContrast(neutral['600'], bgs, THEME_TARGETS.muted);
  const line = neutral['200'];
  // Start at the brand's own step but never lighter than 500, then go darker until it passes.
  const start = RAMP_STEPS.indexOf(brandStep) < RAMP_STEPS.indexOf('500') ? '500' : brandStep;
  const accent = pickStep(brandR, start, 1, bgs, THEME_TARGETS.accent);
  const accentSoft = oklchToHex({ l: 0.94, c: Math.min(0.05, brandC * 0.35), h: brandH });
  return {
    canvas,
    surface,
    ink,
    muted,
    line,
    accent,
    accentSoft,
    onAccent: pickOnAccent(accent, ink),
    success: pickStep(sem.success, '600', 1, bgs, THEME_TARGETS.semantic),
    warning: pickStep(sem.warning, '600', 1, bgs, THEME_TARGETS.semantic),
    danger: pickStep(sem.danger, '600', 1, bgs, THEME_TARGETS.semantic),
  };
}

function buildDarkTheme(
  brandR: Ramp,
  brandStep: RampStep,
  neutral: Ramp,
  sem: SemanticRamps,
  brandC: number,
  brandH: number,
  tint: number,
): ThemeColors {
  // Dark canvas and surface sit below the 950 step so cards still read as raised.
  const canvas = oklchToHex({ l: 0.18, c: tint * 1.6, h: brandH });
  const surface = oklchToHex({ l: 0.225, c: tint * 1.6, h: brandH });
  const bgs = [canvas, surface];
  const ink = ensureContrast(neutral['50'], bgs, THEME_TARGETS.ink);
  const muted = ensureContrast(neutral['300'], bgs, THEME_TARGETS.muted);
  const line = oklchToHex({ l: 0.31, c: tint * 1.6, h: brandH });
  // Start at the brand's own step but never darker than 400, then go lighter until it passes.
  const start = RAMP_STEPS.indexOf(brandStep) > RAMP_STEPS.indexOf('400') ? '400' : brandStep;
  const accent = pickStep(brandR, start, -1, bgs, THEME_TARGETS.accent);
  const accentSoft = oklchToHex({ l: 0.3, c: Math.min(0.09, brandC * 0.5), h: brandH });
  return {
    canvas,
    surface,
    ink,
    muted,
    line,
    accent,
    accentSoft,
    onAccent: pickOnAccent(accent, canvas),
    success: pickStep(sem.success, '400', -1, bgs, THEME_TARGETS.semantic),
    warning: pickStep(sem.warning, '400', -1, bgs, THEME_TARGETS.semantic),
    danger: pickStep(sem.danger, '400', -1, bgs, THEME_TARGETS.semantic),
  };
}

/**
 * List every contrast requirement a theme misses, as plain sentences. Empty when it passes.
 * Text roles are checked against both canvas and surface.
 */
export function themeIssues(t: ThemeColors): string[] {
  const issues: string[] = [];
  const check = (role: keyof ThemeColors, target: number, bgs: (keyof ThemeColors)[]): void => {
    for (const bg of bgs) {
      const r = contrastRatio(t[role], t[bg]);
      if (r < target) issues.push(`${role} on ${bg} is ${r.toFixed(2)}:1, needs ${target}:1`);
    }
  };
  check('ink', THEME_TARGETS.ink, ['canvas', 'surface']);
  check('muted', THEME_TARGETS.muted, ['canvas', 'surface']);
  check('accent', THEME_TARGETS.accent, ['canvas', 'surface']);
  check('onAccent', THEME_TARGETS.onAccent, ['accent']);
  check('success', THEME_TARGETS.semantic, ['canvas', 'surface']);
  check('warning', THEME_TARGETS.semantic, ['canvas', 'surface']);
  check('danger', THEME_TARGETS.semantic, ['canvas', 'surface']);
  return issues;
}

export interface ContrastPair {
  fg: string;
  bg: string;
  fgHex: string;
  bgHex: string;
  ratio: number;
  /** 4.5:1, normal text */
  aa: boolean;
  /** 3:1, large text and UI parts */
  aaLarge: boolean;
  /** 7:1, normal text */
  aaa: boolean;
  /** 4.5:1, large text */
  aaaLarge: boolean;
}

/** Every ordered foreground and background pair of the named colors, with WCAG pass flags. */
export function contrastGrid(colors: Record<string, string>): ContrastPair[] {
  const names = Object.keys(colors);
  const out: ContrastPair[] = [];
  for (const fg of names) {
    for (const bg of names) {
      if (fg === bg) continue;
      const fgHex = colors[fg] ?? '';
      const bgHex = colors[bg] ?? '';
      const ratio = contrastRatio(fgHex, bgHex);
      out.push({
        fg,
        bg,
        fgHex,
        bgHex,
        ratio,
        aa: ratio >= 4.5,
        aaLarge: ratio >= 3,
        aaa: ratio >= 7,
        aaaLarge: ratio >= 4.5,
      });
    }
  }
  return out;
}

function themeLines(t: ThemeColors): string {
  return [
    `- canvas (page background): ${t.canvas}`,
    `- surface (cards, panels): ${t.surface}`,
    `- ink (body text): ${t.ink}`,
    `- muted (secondary text): ${t.muted}`,
    `- line (borders, dividers): ${t.line}`,
    `- accent (primary actions, links): ${t.accent}`,
    `- accent soft (selected and highlighted backgrounds): ${t.accentSoft}`,
    `- on accent (text on accent buttons): ${t.onAccent}`,
    `- success: ${t.success}, warning: ${t.warning}, danger: ${t.danger}`,
  ].join('\n');
}

function rampLine(name: string, r: Ramp): string {
  return `- ${name}: ${RAMP_STEPS.map((s) => `${s} ${r[s]}`).join(', ')}`;
}

/** A plain prompt that tells an AI coding tool to apply this palette exactly. */
export function palettePrompt(tokens: ColorTokens): string {
  return [
    `Use this color palette in the app. Brand color: ${tokens.brand}. Use the exact hex values below; do not invent new colors.`,
    '',
    'Light theme:',
    themeLines(tokens.light),
    '',
    'Dark theme:',
    themeLines(tokens.dark),
    '',
    'Ramps (50 is lightest, 950 is darkest):',
    rampLine('brand', tokens.ramps.brand),
    rampLine('neutral', tokens.ramps.neutral),
    rampLine('success', tokens.ramps.success),
    rampLine('warning', tokens.ramps.warning),
    rampLine('danger', tokens.ramps.danger),
    '',
    'Rules:',
    '- Define these as CSS custom properties and switch themes with prefers-color-scheme or a data-theme attribute.',
    '- Use the accent only for the one primary action on a screen and for links. Everything else stays neutral.',
    '- Body text uses ink on canvas or surface (at least 7:1). Secondary text uses muted (at least 4.5:1).',
    '- Text on accent buttons uses on accent (at least 4.5:1). Status text uses success, warning or danger (at least 4.5:1).',
    '- Do not add gradients or extra accent colors. Use ramp steps for hover and pressed states.',
  ].join('\n');
}
