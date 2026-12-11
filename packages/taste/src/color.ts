/**
 * Color math for the taste rules and the contrast tool: CSS color parsing, WCAG luminance and
 * contrast, hue and saturation, alpha compositing and nearest passing color search.
 */

/** sRGB color with channels 0..255 and alpha 0..1. */
export interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface HSL {
  /** 0..360 */
  h: number;
  /** 0..1 */
  s: number;
  /** 0..1 */
  l: number;
}

/** Common CSS named colors. Not the full list of 148; the ones that appear on real pages. */
export const NAMED_COLORS: Record<string, string> = {
  black: '#000000',
  white: '#ffffff',
  red: '#ff0000',
  green: '#008000',
  lime: '#00ff00',
  blue: '#0000ff',
  yellow: '#ffff00',
  cyan: '#00ffff',
  aqua: '#00ffff',
  magenta: '#ff00ff',
  fuchsia: '#ff00ff',
  gray: '#808080',
  grey: '#808080',
  silver: '#c0c0c0',
  maroon: '#800000',
  olive: '#808000',
  purple: '#800080',
  teal: '#008080',
  navy: '#000080',
  orange: '#ffa500',
  pink: '#ffc0cb',
  brown: '#a52a2a',
  gold: '#ffd700',
  indigo: '#4b0082',
  violet: '#ee82ee',
  crimson: '#dc143c',
  coral: '#ff7f50',
  tomato: '#ff6347',
  salmon: '#fa8072',
  khaki: '#f0e68c',
  beige: '#f5f5dc',
  ivory: '#fffff0',
  lavender: '#e6e6fa',
  plum: '#dda0dd',
  orchid: '#da70d6',
  turquoise: '#40e0d0',
  tan: '#d2b48c',
  chocolate: '#d2691e',
  firebrick: '#b22222',
  darkred: '#8b0000',
  darkgreen: '#006400',
  darkblue: '#00008b',
  darkgray: '#a9a9a9',
  darkgrey: '#a9a9a9',
  dimgray: '#696969',
  dimgrey: '#696969',
  lightgray: '#d3d3d3',
  lightgrey: '#d3d3d3',
  gainsboro: '#dcdcdc',
  whitesmoke: '#f5f5f5',
  slategray: '#708090',
  slategrey: '#708090',
  steelblue: '#4682b4',
  royalblue: '#4169e1',
  dodgerblue: '#1e90ff',
  deepskyblue: '#00bfff',
  skyblue: '#87ceeb',
  lightblue: '#add8e6',
  midnightblue: '#191970',
  rebeccapurple: '#663399',
  blueviolet: '#8a2be2',
  mediumpurple: '#9370db',
  darkviolet: '#9400d3',
  hotpink: '#ff69b4',
  deeppink: '#ff1493',
  seagreen: '#2e8b57',
  forestgreen: '#228b22',
  limegreen: '#32cd32',
  springgreen: '#00ff7f',
  darkorange: '#ff8c00',
  goldenrod: '#daa520',
  snow: '#fffafa',
  linen: '#faf0e6',
  mintcream: '#f5fffa',
  aliceblue: '#f0f8ff',
  ghostwhite: '#f8f8ff',
};

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

function parseChannel(raw: string, max: number): number {
  const s = raw.trim();
  if (s.endsWith('%')) return (parseFloat(s) / 100) * max;
  return parseFloat(s);
}

function parseAlpha(raw: string | undefined): number {
  if (raw === undefined) return 1;
  const s = raw.trim();
  if (s === '') return 1;
  if (s.endsWith('%')) return clamp(parseFloat(s) / 100, 0, 1);
  return clamp(parseFloat(s), 0, 1);
}

function parseHue(raw: string): number {
  const s = raw.trim().toLowerCase();
  const n = parseFloat(s);
  if (s.endsWith('turn')) return n * 360;
  if (s.endsWith('rad')) return (n * 180) / Math.PI;
  if (s.endsWith('grad')) return n * 0.9;
  return n;
}

/** Split the inside of rgb()/hsl() into channels and optional alpha (comma or space syntax). */
function splitArgs(inner: string): { parts: string[]; alpha: string | undefined } {
  let body = inner.trim();
  let alpha: string | undefined;
  if (body.includes('/')) {
    const [a, b] = body.split('/');
    body = (a ?? '').trim();
    alpha = (b ?? '').trim();
  }
  const parts = body.includes(',')
    ? body.split(',').map((p) => p.trim())
    : body.split(/\s+/).filter(Boolean);
  if (alpha === undefined && parts.length === 4) alpha = parts.pop();
  return { parts, alpha };
}

/**
 * Parse a CSS color: #rgb, #rgba, #rrggbb, #rrggbbaa, rgb(), rgba(), hsl(), hsla(), common
 * names and transparent. Returns null for anything else (gradients, var(), currentColor).
 */
export function parseColor(input: string | null | undefined): RGBA | null {
  if (!input) return null;
  const s = input.trim().toLowerCase();
  if (s === '') return null;
  if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  const named = NAMED_COLORS[s];
  if (named) return parseColor(named);

  if (s.startsWith('#')) {
    const hex = s.slice(1);
    if (!/^[0-9a-f]+$/.test(hex)) return null;
    if (hex.length === 3 || hex.length === 4) {
      const c = hex.split('').map((ch) => parseInt(ch + ch, 16));
      return {
        r: c[0] ?? 0,
        g: c[1] ?? 0,
        b: c[2] ?? 0,
        a: hex.length === 4 ? (c[3] ?? 255) / 255 : 1,
      };
    }
    if (hex.length === 6 || hex.length === 8) {
      const c = [0, 2, 4, 6].map((i) => parseInt(hex.slice(i, i + 2), 16));
      return {
        r: c[0] ?? 0,
        g: c[1] ?? 0,
        b: c[2] ?? 0,
        a: hex.length === 8 ? (c[3] ?? 255) / 255 : 1,
      };
    }
    return null;
  }

  const fn = /^(rgba?|hsla?)\((.*)\)$/.exec(s);
  if (!fn) return null;
  const kind = fn[1] ?? '';
  const { parts, alpha } = splitArgs(fn[2] ?? '');
  if (parts.length !== 3) return null;
  const a = parseAlpha(alpha);
  if (kind.startsWith('rgb')) {
    const [r, g, b] = parts.map((p) => clamp(parseChannel(p, 255), 0, 255));
    if ([r, g, b].some((v) => v === undefined || Number.isNaN(v))) return null;
    return { r: r ?? 0, g: g ?? 0, b: b ?? 0, a };
  }
  const h = parseHue(parts[0] ?? '');
  const sat = clamp(parseFloat(parts[1] ?? '') / 100, 0, 1);
  const l = clamp(parseFloat(parts[2] ?? '') / 100, 0, 1);
  if ([h, sat, l].some(Number.isNaN)) return null;
  return { ...hslToRgb({ h, s: sat, l }), a };
}

/** True when the string parses as a color. */
export function isColor(input: string): boolean {
  return parseColor(input) !== null;
}

function hex2(n: number): string {
  return Math.round(clamp(n, 0, 255))
    .toString(16)
    .padStart(2, '0');
}

/** Format as #rrggbb, or #rrggbbaa when alpha is below 1 and includeAlpha is set. */
export function toHex(c: RGBA, includeAlpha = false): string {
  const base = `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`;
  return includeAlpha && c.a < 1 ? base + hex2(c.a * 255) : base;
}

/** Normalize any parseable CSS color to lowercase #rrggbb (alpha dropped). Null if unparseable. */
export function normalizeHex(input: string): string | null {
  const c = parseColor(input);
  return c ? toHex(c) : null;
}

export function rgbToHsl(c: Pick<RGBA, 'r' | 'g' | 'b'>): HSL {
  const r = c.r / 255;
  const g = c.g / 255;
  const b = c.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return { h, s: clamp(s, 0, 1), l };
}

export function hslToRgb(hsl: HSL): Omit<RGBA, 'a'> {
  const h = (((hsl.h % 360) + 360) % 360) / 60;
  const c = (1 - Math.abs(2 * hsl.l - 1)) * hsl.s;
  const x = c * (1 - Math.abs((h % 2) - 1));
  const m = hsl.l - c / 2;
  let rgb: [number, number, number];
  if (h < 1) rgb = [c, x, 0];
  else if (h < 2) rgb = [x, c, 0];
  else if (h < 3) rgb = [0, c, x];
  else if (h < 4) rgb = [0, x, c];
  else if (h < 5) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  return { r: (rgb[0] + m) * 255, g: (rgb[1] + m) * 255, b: (rgb[2] + m) * 255 };
}

/** Hue in degrees 0..360 (0 for grays). */
export function hue(c: RGBA): number {
  return rgbToHsl(c).h;
}

/** HSL saturation 0..1. */
export function saturation(c: RGBA): number {
  return rgbToHsl(c).s;
}

/**
 * Chroma-like colorfulness 0..1 (max - min channel). Better than HSL saturation for deciding
 * whether a color reads as gray: near-white and near-black colors can have high HSL saturation.
 */
export function chroma(c: RGBA): number {
  return (Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b)) / 255;
}

/** True when the color reads as a neutral (gray, near white, near black). */
export function isNeutral(c: RGBA, threshold = 0.1): boolean {
  return chroma(c) < threshold;
}

/** Smallest angular distance between two hues, 0..180. */
export function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/** Composite a (possibly translucent) foreground over a background. Result is opaque if bg is. */
export function composite(fg: RGBA, bg: RGBA): RGBA {
  const a = fg.a + bg.a * (1 - fg.a);
  if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
  const ch = (f: number, b: number): number => (f * fg.a + b * bg.a * (1 - fg.a)) / a;
  return { r: ch(fg.r, bg.r), g: ch(fg.g, bg.g), b: ch(fg.b, bg.b), a };
}

function linear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** WCAG 2 relative luminance, 0..1. Alpha is ignored; composite first. */
export function luminance(c: Pick<RGBA, 'r' | 'g' | 'b'>): number {
  return 0.2126 * linear(c.r) + 0.7152 * linear(c.g) + 0.0722 * linear(c.b);
}

/**
 * WCAG contrast ratio 1..21. Translucent foregrounds are composited over the background and
 * translucent backgrounds over white.
 */
export function contrastRatio(fg: RGBA | string, bg: RGBA | string): number {
  const WHITE: RGBA = { r: 255, g: 255, b: 255, a: 1 };
  const b0 = typeof bg === 'string' ? parseColor(bg) : bg;
  const f0 = typeof fg === 'string' ? parseColor(fg) : fg;
  if (!b0 || !f0) return 1;
  const b = b0.a < 1 ? composite(b0, WHITE) : b0;
  const f = f0.a < 1 ? composite(f0, b) : f0;
  const l1 = luminance(f);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/** Round a ratio down to 2 decimals the way WCAG tools display it (4.478 -> 4.47). */
export function formatRatio(ratio: number): string {
  return (Math.floor(ratio * 100) / 100).toFixed(2);
}

/** WCAG large text: 24px and up, or 18.66px (14pt) and up when bold (700+). */
export function isLargeText(fontSize: number, fontWeight: number): boolean {
  return fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
}

/** Minimum AA ratio for text at this size and weight. */
export function requiredRatio(
  fontSize: number,
  fontWeight: number,
  level: 'AA' | 'AAA' = 'AA',
): number {
  const large = isLargeText(fontSize, fontWeight);
  if (level === 'AAA') return large ? 4.5 : 7;
  return large ? 3 : 4.5;
}

/**
 * Nearest color to `fg` (same hue and saturation, lightness moved as little as possible) that
 * reaches `target` contrast against `bg`. Returns the original color when it already passes,
 * and black or white as the last resort.
 */
export function nearestPassingColor(fg: RGBA | string, bg: RGBA | string, target = 4.5): RGBA {
  const f = typeof fg === 'string' ? parseColor(fg) : fg;
  const b = typeof bg === 'string' ? parseColor(bg) : bg;
  if (!f || !b) return { r: 0, g: 0, b: 0, a: 1 };
  const opaque = { ...f, a: 1 };
  if (contrastRatio(opaque, b) >= target) return opaque;
  const hsl = rgbToHsl(opaque);
  let best: RGBA | null = null;
  let bestDelta = Infinity;
  for (const dir of [-1, 1]) {
    // Binary search the lightness along this direction for the closest passing value.
    const edge = dir < 0 ? 0 : 1;
    const atEdge: RGBA = { ...hslToRgb({ ...hsl, l: edge }), a: 1 };
    if (contrastRatio(atEdge, b) < target) continue;
    let lo = hsl.l;
    let hi = edge;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      const c: RGBA = { ...hslToRgb({ ...hsl, l: mid }), a: 1 };
      if (contrastRatio(c, b) >= target) hi = mid;
      else lo = mid;
    }
    // Round to integer channels, then nudge until it still passes after rounding.
    let l = hi;
    let cand: RGBA = roundRgba({ ...hslToRgb({ ...hsl, l }), a: 1 });
    for (let i = 0; i < 50 && contrastRatio(cand, b) < target; i++) {
      l = clamp(l + dir * 0.002, 0, 1);
      cand = roundRgba({ ...hslToRgb({ ...hsl, l }), a: 1 });
    }
    const delta = Math.abs(l - hsl.l);
    if (contrastRatio(cand, b) >= target && delta < bestDelta) {
      best = cand;
      bestDelta = delta;
    }
  }
  if (best) return best;
  const black: RGBA = { r: 0, g: 0, b: 0, a: 1 };
  const white: RGBA = { r: 255, g: 255, b: 255, a: 1 };
  return contrastRatio(black, b) >= contrastRatio(white, b) ? black : white;
}

function roundRgba(c: RGBA): RGBA {
  return { r: Math.round(c.r), g: Math.round(c.g), b: Math.round(c.b), a: c.a };
}

/** Mix two colors in sRGB; t = 0 gives a, t = 1 gives b. */
export function mix(a: RGBA, b: RGBA, t: number): RGBA {
  return {
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
    a: a.a + (b.a - a.a) * t,
  };
}

/** Euclidean distance in RGB, 0..441. Cheap perceptual proxy for clustering. */
export function rgbDistance(a: RGBA, b: RGBA): number {
  return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
}

/** Extract every color literal (hex, rgb[a], hsl[a]) from a CSS value like a gradient or shadow. */
export function extractColors(value: string): RGBA[] {
  const out: RGBA[] = [];
  const re = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/g;
  for (const m of value.matchAll(re)) {
    const c = parseColor(m[0]);
    if (c) out.push(c);
  }
  return out;
}

/** Format as "H S% L%" for shadcn-style HSL variables. */
export function toHslTriplet(c: RGBA): string {
  const { h, s, l } = rgbToHsl(c);
  return `${Math.round(h)} ${Math.round(s * 1000) / 10}% ${Math.round(l * 1000) / 10}%`;
}
