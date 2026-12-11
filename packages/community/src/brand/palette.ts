/**
 * Palette generator: OKLCH ramps from one seed color, neutrals tinted by the brand hue,
 * semantic colors and role colors whose text pairs are guaranteed to reach 4.5:1.
 * No dependencies; OKLab math from Björn Ottosson's reference implementation.
 */
import type { Brief } from './brief';
import { normalizeHexColor } from './brief';
import { clamp, hashString } from './util';

export interface Oklch {
  l: number;
  c: number;
  h: number;
}

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export const RAMP_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
export type RampStep = (typeof RAMP_STEPS)[number];
export type Ramp = Record<RampStep, string>;

export interface Roles {
  canvas: string;
  surface: string;
  ink: string;
  muted: string;
  line: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  success: string;
  warning: string;
  danger: string;
}

export type RoleName = keyof Roles;

export interface ContrastCheck {
  mode: 'light' | 'dark';
  fg: RoleName;
  bg: RoleName;
  ratio: number;
}

export interface Palette {
  /** Seed color the palette was built from (#rrggbb). */
  seed: string;
  /** Seed hue in OKLCH degrees. */
  hue: number;
  /** Brand ramps. Light: 50 lightest to 950 darkest. Dark: 50 darkest to 950 lightest. */
  brand: { light: Ramp; dark: Ramp };
  /** Neutrals tinted by the brand hue, same direction as the brand ramps. */
  neutral: { light: Ramp; dark: Ramp };
  /** Semantic colors that pass 4.5:1 as text on canvas and surface. */
  semantic: {
    success: { light: string; dark: string };
    warning: { light: string; dark: string };
    danger: { light: string; dark: string };
  };
  /** Role colors used by the design system. */
  roles: { light: Roles; dark: Roles };
  /** Every text pair that must reach 4.5:1 and its measured ratio. */
  checks: ContrastCheck[];
}

export const MIN_TEXT_CONTRAST = 4.5;

// ---------- color math ----------

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c: number): number {
  return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

/** sRGB (0..1 channels) to OKLCH. Hue in degrees 0..360. */
export function rgbToOklch({ r, g, b }: Rgb): Oklch {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const c = Math.sqrt(A * A + B * B);
  let h = (Math.atan2(B, A) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { l: L, c, h: c < 1e-4 ? 0 : h };
}

/** OKLCH to linear-light sRGB; channels may fall outside 0..1 when out of gamut. */
function oklchToRgbRaw({ l: L, c, h }: Oklch): Rgb {
  const hr = (h * Math.PI) / 180;
  const A = c * Math.cos(hr);
  const B = c * Math.sin(hr);
  const l = Math.pow(L + 0.3963377774 * A + 0.2158037573 * B, 3);
  const m = Math.pow(L - 0.1055613458 * A - 0.0638541728 * B, 3);
  const s = Math.pow(L - 0.0894841775 * A - 1.291485548 * B, 3);
  return {
    r: 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    g: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    b: -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  };
}

function inGamut(lin: Rgb): boolean {
  const e = 1e-6;
  return [lin.r, lin.g, lin.b].every((v) => v >= -e && v <= 1 + e);
}

/** OKLCH to sRGB, reducing chroma (keeping lightness and hue) until the color fits sRGB. */
export function oklchToRgb(color: Oklch): Rgb {
  const l = clamp(color.l, 0, 1);
  let lin = oklchToRgbRaw({ ...color, l });
  if (!inGamut(lin)) {
    let lo = 0;
    let hi = color.c;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(oklchToRgbRaw({ l, c: mid, h: color.h }))) lo = mid;
      else hi = mid;
    }
    lin = oklchToRgbRaw({ l, c: lo, h: color.h });
  }
  return {
    r: clamp(linearToSrgb(clamp(lin.r, 0, 1)), 0, 1),
    g: clamp(linearToSrgb(clamp(lin.g, 0, 1)), 0, 1),
    b: clamp(linearToSrgb(clamp(lin.b, 0, 1)), 0, 1),
  };
}

export function hexToRgb(hex: string): Rgb {
  const n = normalizeHexColor(hex);
  if (!n) throw new Error(`Invalid hex color: ${hex}`);
  return {
    r: parseInt(n.slice(1, 3), 16) / 255,
    g: parseInt(n.slice(3, 5), 16) / 255,
    b: parseInt(n.slice(5, 7), 16) / 255,
  };
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const h = (v: number) =>
    Math.round(clamp(v, 0, 1) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

export function hexToOklch(hex: string): Oklch {
  return rgbToOklch(hexToRgb(hex));
}

export function oklchToHex(color: Oklch): string {
  return rgbToHex(oklchToRgb(color));
}

/** WCAG 2 relative luminance. */
export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

/** WCAG 2 contrast ratio between two hex colors, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Shortest signed angle from `from` to `to`, in degrees (-180..180]. */
export function hueDelta(from: number, to: number): number {
  let d = (((to - from) % 360) + 360) % 360;
  if (d > 180) d -= 360;
  return d;
}

export function normalizeHue(h: number): number {
  return ((h % 360) + 360) % 360;
}

/** Circular weighted mean of hues in degrees. */
export function meanHue(hues: { h: number; w: number }[]): number | null {
  let x = 0;
  let y = 0;
  for (const { h, w } of hues) {
    x += Math.cos((h * Math.PI) / 180) * w;
    y += Math.sin((h * Math.PI) / 180) * w;
  }
  if (Math.abs(x) < 1e-9 && Math.abs(y) < 1e-9) return null;
  return normalizeHue((Math.atan2(y, x) * 180) / Math.PI);
}

/**
 * Move `fg` lightness away from the backgrounds until it reaches `target` against all of them.
 * Hue is kept; chroma is reduced only where sRGB requires it. Falls back to black or white.
 */
export function ensureContrast(
  fg: string,
  backgrounds: string[],
  target = MIN_TEXT_CONTRAST,
): string {
  const goal = target + 0.05;
  const passes = (hex: string) => backgrounds.every((bg) => contrastRatio(hex, bg) >= goal);
  if (passes(fg)) return fg;
  const meanLum =
    backgrounds.reduce((sum, bg) => sum + relativeLuminance(bg), 0) /
    Math.max(1, backgrounds.length);
  const darken = meanLum > 0.18;
  const start = hexToOklch(fg);
  for (let i = 1; i <= 200; i++) {
    const l = darken ? start.l - i * 0.005 : start.l + i * 0.005;
    if (l < 0 || l > 1) break;
    const hex = oklchToHex({ ...start, l });
    if (passes(hex)) return hex;
  }
  const fallback = darken ? '#000000' : '#ffffff';
  return fallback;
}

// ---------- seed selection ----------

/** Feel words mapped to a hue (OKLCH degrees) and chroma. */
export const FEEL_COLORS: Record<string, { h: number; c: number }> = {
  calm: { h: 215, c: 0.1 },
  serene: { h: 195, c: 0.08 },
  quiet: { h: 235, c: 0.07 },
  gentle: { h: 200, c: 0.07 },
  soft: { h: 320, c: 0.07 },
  trust: { h: 255, c: 0.12 },
  trustworthy: { h: 255, c: 0.12 },
  reliable: { h: 250, c: 0.11 },
  honest: { h: 230, c: 0.09 },
  serious: { h: 260, c: 0.08 },
  professional: { h: 255, c: 0.1 },
  clean: { h: 240, c: 0.09 },
  clear: { h: 235, c: 0.1 },
  simple: { h: 240, c: 0.08 },
  minimal: { h: 260, c: 0.05 },
  technical: { h: 250, c: 0.1 },
  precise: { h: 245, c: 0.1 },
  focused: { h: 265, c: 0.12 },
  sharp: { h: 260, c: 0.14 },
  modern: { h: 270, c: 0.14 },
  innovative: { h: 280, c: 0.15 },
  smart: { h: 265, c: 0.13 },
  bold: { h: 30, c: 0.19 },
  confident: { h: 25, c: 0.17 },
  energetic: { h: 40, c: 0.18 },
  vibrant: { h: 355, c: 0.2 },
  loud: { h: 20, c: 0.2 },
  playful: { h: 330, c: 0.17 },
  fun: { h: 320, c: 0.18 },
  creative: { h: 310, c: 0.16 },
  friendly: { h: 55, c: 0.14 },
  warm: { h: 50, c: 0.14 },
  welcoming: { h: 60, c: 0.13 },
  cozy: { h: 45, c: 0.1 },
  human: { h: 45, c: 0.11 },
  earthy: { h: 65, c: 0.08 },
  natural: { h: 145, c: 0.1 },
  organic: { h: 130, c: 0.1 },
  fresh: { h: 160, c: 0.13 },
  healthy: { h: 150, c: 0.12 },
  growth: { h: 145, c: 0.13 },
  elegant: { h: 300, c: 0.08 },
  luxury: { h: 290, c: 0.07 },
  luxurious: { h: 290, c: 0.07 },
  premium: { h: 285, c: 0.09 },
  refined: { h: 295, c: 0.07 },
  editorial: { h: 20, c: 0.1 },
  classic: { h: 30, c: 0.08 },
};

function feelColor(word: string): { h: number; c: number } | undefined {
  const exact = FEEL_COLORS[word];
  if (exact) return exact;
  const key = Object.keys(FEEL_COLORS).find((k) => word.startsWith(k) || k.startsWith(word));
  return key && word.length >= 4 ? FEEL_COLORS[key] : undefined;
}

export interface SeedOptions {
  /** Hex colors from chosen patterns or systems; chromatic ones pull the hue toward them. */
  pickColors?: string[];
  /** Variant number for regenerate; 0 is the default result. */
  variant?: number;
}

/** Deterministic seed color for a brief. Uses brief.color when given. */
export function seedColorFor(
  brief: Pick<Brief, 'name' | 'feel' | 'color'>,
  opts: SeedOptions = {},
): string {
  const variant = opts.variant ?? 0;
  if (brief.color) {
    const hex = normalizeHexColor(brief.color);
    if (hex) {
      if (variant === 0) return hex;
      const c = hexToOklch(hex);
      const factors = [1, 0.8, 1.15, 0.65];
      const f = factors[variant % factors.length] ?? 1;
      return oklchToHex({ ...c, c: c.c * f, h: normalizeHue(c.h + ((variant % 3) - 1) * 8) });
    }
  }
  const matches = brief.feel.map(feelColor).filter((m): m is { h: number; c: number } => !!m);
  const nameHash = hashString(brief.name.toLowerCase());
  let hue = meanHue(matches.map((m) => ({ h: m.h, w: 1 }))) ?? nameHash % 360;
  let chroma = matches.length ? matches.reduce((s, m) => s + m.c, 0) / matches.length : 0.12;

  const picks = (opts.pickColors ?? [])
    .map((p) => normalizeHexColor(p))
    .filter((p): p is string => !!p)
    .map(hexToOklch)
    .filter((p) => p.c > 0.04);
  if (picks.length) {
    const pickHue = meanHue(picks.map((p) => ({ h: p.h, w: p.c })));
    if (pickHue !== null) hue = normalizeHue(hue + hueDelta(hue, pickHue) * 0.5);
    const pickChroma = picks.reduce((s, p) => s + p.c, 0) / picks.length;
    chroma = (chroma + pickChroma) / 2;
  }

  // Small per-name jitter so two brands with the same words differ; variants rotate further.
  const jitter = ((nameHash >>> 8) % 17) - 8;
  const variantShift =
    variant === 0 ? 0 : (variant % 2 === 1 ? 1 : -1) * (18 + 9 * Math.floor((variant - 1) / 2));
  hue = normalizeHue(hue + jitter + variantShift);
  return oklchToHex({ l: 0.55, c: clamp(chroma, 0.03, 0.22), h: hue });
}

// ---------- ramps ----------

const LIGHT_L = [0.975, 0.94, 0.885, 0.81, 0.72, 0.63, 0.54, 0.46, 0.38, 0.3, 0.24];
const DARK_L = [0.17, 0.21, 0.26, 0.32, 0.4, 0.5, 0.6, 0.7, 0.8, 0.89, 0.95];
const LIGHT_C = [0.12, 0.25, 0.45, 0.7, 0.9, 1, 1, 0.92, 0.8, 0.65, 0.5];
const DARK_C = [0.45, 0.55, 0.65, 0.8, 0.92, 1, 1, 0.9, 0.7, 0.45, 0.2];

function ramp(hue: number, chroma: number, ls: number[], cs: number[]): Ramp {
  const out = {} as Ramp;
  RAMP_STEPS.forEach((step, i) => {
    out[step] = oklchToHex({ l: ls[i] ?? 0.5, c: chroma * (cs[i] ?? 1), h: hue });
  });
  return out;
}

function flatRamp(hue: number, chroma: number, ls: number[]): Ramp {
  return ramp(
    hue,
    chroma,
    ls,
    ls.map(() => 1),
  );
}

const SEMANTIC_HUES = { success: 155, warning: 70, danger: 27 } as const;

/** Build the full palette from a seed hex color. Deterministic and fast. */
export function buildPalette(seedHex: string): Palette {
  const seed = normalizeHexColor(seedHex);
  if (!seed) throw new Error(`Invalid seed color: ${seedHex}`);
  const s = hexToOklch(seed);
  const hue = s.c < 0.01 ? 270 : s.h;
  const chroma = clamp(s.c, 0.02, 0.2);
  const neutralC = Math.min(0.016, 0.004 + chroma * 0.06);

  const brand = {
    light: ramp(hue, chroma, LIGHT_L, LIGHT_C),
    dark: ramp(hue, chroma, DARK_L, DARK_C),
  };
  const neutral = {
    light: flatRamp(hue, neutralC, LIGHT_L),
    dark: flatRamp(hue, neutralC, DARK_L),
  };

  // Light roles
  const lCanvas = oklchToHex({ l: 0.972, c: neutralC * 1.4, h: hue });
  const lSurface = '#ffffff';
  const lAccentSoft = brand.light[100];
  const lAccent = ensureContrast(brand.light[600], [lCanvas, lSurface, lAccentSoft]);
  const lSemantic = (h: number) =>
    ensureContrast(oklchToHex({ l: 0.52, c: 0.14, h }), [lCanvas, lSurface]);
  const light: Roles = {
    canvas: lCanvas,
    surface: lSurface,
    ink: ensureContrast(neutral.light[950], [lCanvas, lSurface, lAccentSoft], 7),
    muted: ensureContrast(neutral.light[600], [lCanvas, lSurface]),
    line: neutral.light[200],
    accent: lAccent,
    accentSoft: lAccentSoft,
    onAccent: ensureContrast('#ffffff', [lAccent]),
    success: lSemantic(SEMANTIC_HUES.success),
    warning: lSemantic(SEMANTIC_HUES.warning),
    danger: lSemantic(SEMANTIC_HUES.danger),
  };

  // Dark roles
  const dCanvas = oklchToHex({ l: 0.18, c: neutralC * 2.2, h: hue });
  const dSurface = oklchToHex({ l: 0.225, c: neutralC * 2.2, h: hue });
  const dAccentSoft = brand.dark[200];
  const dAccent = ensureContrast(brand.dark[700], [dCanvas, dSurface, dAccentSoft]);
  const dSemantic = (h: number) =>
    ensureContrast(oklchToHex({ l: 0.76, c: 0.13, h }), [dCanvas, dSurface]);
  const dark: Roles = {
    canvas: dCanvas,
    surface: dSurface,
    ink: ensureContrast(neutral.dark[950], [dCanvas, dSurface, dAccentSoft], 7),
    muted: ensureContrast(neutral.dark[700], [dCanvas, dSurface]),
    line: oklchToHex({ l: 0.3, c: neutralC * 2.2, h: hue }),
    accent: dAccent,
    accentSoft: dAccentSoft,
    onAccent: ensureContrast(dCanvas, [dAccent]),
    success: dSemantic(SEMANTIC_HUES.success),
    warning: dSemantic(SEMANTIC_HUES.warning),
    danger: dSemantic(SEMANTIC_HUES.danger),
  };

  const roles = { light, dark };
  return {
    seed,
    hue: Math.round(hue * 10) / 10,
    brand,
    neutral,
    semantic: {
      success: { light: light.success, dark: dark.success },
      warning: { light: light.warning, dark: dark.warning },
      danger: { light: light.danger, dark: dark.danger },
    },
    roles,
    checks: contrastChecks(roles),
  };
}

/** Text pairs that must reach 4.5:1 in both modes. */
export const TEXT_PAIRS: [RoleName, RoleName][] = [
  ['ink', 'canvas'],
  ['ink', 'surface'],
  ['ink', 'accentSoft'],
  ['muted', 'canvas'],
  ['muted', 'surface'],
  ['accent', 'canvas'],
  ['accent', 'surface'],
  ['accent', 'accentSoft'],
  ['onAccent', 'accent'],
  ['success', 'canvas'],
  ['success', 'surface'],
  ['warning', 'canvas'],
  ['warning', 'surface'],
  ['danger', 'canvas'],
  ['danger', 'surface'],
];

export function contrastChecks(roles: { light: Roles; dark: Roles }): ContrastCheck[] {
  const out: ContrastCheck[] = [];
  for (const mode of ['light', 'dark'] as const) {
    for (const [fg, bg] of TEXT_PAIRS) {
      const ratio = contrastRatio(roles[mode][fg], roles[mode][bg]);
      out.push({ mode, fg, bg, ratio: Math.round(ratio * 100) / 100 });
    }
  }
  return out;
}
