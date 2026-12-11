/**
 * "Surprise me": pick the taste closest to the pressed page by cosine similarity of style vectors.
 * A style vector is a small, explainable embedding of a design: darkness, accent hue (as a point
 * on the color wheel), accent saturation, corner roundness, density and headline serif-ness.
 * The same function embeds tastes (from tokens) and pages (from a PageSample), so they compare.
 */
import { luminance, parseColor, rgbToHsl, isNeutral, type RGBA } from '../color';
import type { PageSample } from '../sample';
import type { Taste, TasteTokens } from './types';

export interface StyleFeatures {
  /** 0 light .. 1 dark canvas. */
  darkness: number;
  /** Accent hue in degrees, or null for a neutral (no accent) design. */
  accentHue: number | null;
  /** Accent saturation 0..1. */
  accentSat: number;
  /** Typical control radius in px. */
  radius: number;
  /** 0 airy .. 1 compact. */
  density: number;
  /** 0 sans .. 1 serif headlines. */
  serif: number;
}

const SERIF =
  /serif|georgia|times|garamond|fraunces|playfair|merriweather|lora|tiempos|mackinac|newsreader/i;
const SANS = /sans-serif/i;

export function isSerifFamily(family: string): boolean {
  const first = family.split(',')[0] ?? '';
  return SERIF.test(first) && !SANS.test(first);
}

export function styleVector(f: StyleFeatures): number[] {
  const hueWeight = f.accentHue === null ? 0 : Math.min(1, f.accentSat * 1.4);
  const rad = ((f.accentHue ?? 0) * Math.PI) / 180;
  return [
    f.darkness * 1.6,
    Math.cos(rad) * hueWeight,
    Math.sin(rad) * hueWeight,
    Math.min(1, f.radius / 16),
    f.density,
    f.serif * 0.8,
  ];
}

export function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  if (na === 0 || nb === 0) return 0;
  return dot / Math.sqrt(na * nb);
}

export function tokensToFeatures(t: TasteTokens): StyleFeatures {
  const pal = t.color[t.scheme];
  const canvas = parseColor(pal.canvas)!;
  const accent = parseColor(pal.accent)!;
  const hsl = rgbToHsl(accent);
  return {
    darkness: 1 - luminance(canvas),
    accentHue: isNeutral(accent) ? null : hsl.h,
    accentSat: hsl.s,
    radius: t.radius.control,
    density: t.density === 'compact' ? 1 : t.density === 'regular' ? 0.5 : 0,
    serif: isSerifFamily(t.type.head.family) ? 1 : 0,
  };
}

export function tasteVector(t: TasteTokens): number[] {
  return styleVector(tokensToFeatures(t));
}

/** Estimate the style features of a captured page. */
export function sampleToFeatures(s: PageSample): StyleFeatures {
  const area = (e: PageSample['elements'][number]) => Math.max(0, e.box.w) * Math.max(0, e.box.h);
  // Canvas: background with the most painted area.
  const bgArea = new Map<string, number>();
  for (const e of s.elements) {
    const c = parseColor(e.backgroundColor);
    if (!c || c.a < 0.9) continue;
    const key = `${c.r},${c.g},${c.b}`;
    bgArea.set(key, (bgArea.get(key) ?? 0) + area(e));
  }
  let canvas: RGBA = { r: 255, g: 255, b: 255, a: 1 };
  let best = -1;
  for (const [k, v] of bgArea) {
    if (v > best) {
      best = v;
      const [r, g, b] = k.split(',').map(Number) as [number, number, number];
      canvas = { r, g, b, a: 1 };
    }
  }
  if (bgArea.size === 0 && s.theme === 'dark') canvas = { r: 20, g: 20, b: 24, a: 1 };
  // Accent: the most used saturated color on interactive elements, else anywhere.
  const accentCount = new Map<string, { c: RGBA; n: number }>();
  for (const e of s.elements) {
    for (const value of [e.backgroundColor, e.interactive ? e.color : '']) {
      const c = parseColor(value);
      if (!c || c.a < 0.5 || isNeutral(c)) continue;
      const key = `${c.r},${c.g},${c.b}`;
      const prev = accentCount.get(key) ?? { c, n: 0 };
      prev.n += e.interactive ? 3 : 1;
      accentCount.set(key, prev);
    }
  }
  let accent: RGBA | null = null;
  let n = 0;
  for (const v of accentCount.values()) {
    if (v.n > n) {
      n = v.n;
      accent = v.c;
    }
  }
  const radii = s.elements
    .filter((e) => e.interactive && e.borderRadius > 0)
    .map((e) => e.borderRadius)
    .sort((a, b) => a - b);
  const radius = radii.length ? Math.min(radii[Math.floor(radii.length / 2)]!, 24) : 4;
  const bodySizes = s.elements.filter((e) => e.text && e.tag === 'p').map((e) => e.fontSize);
  const body = bodySizes.length ? bodySizes.reduce((a, b) => a + b, 0) / bodySizes.length : 16;
  const pageHeight = Math.max(1, ...s.elements.map((e) => e.box.y + e.box.h));
  const textPerScreen =
    s.elements.filter((e) => e.text).length /
    Math.max(1, pageHeight / Math.max(1, s.viewport.height));
  const density = Math.max(
    0,
    Math.min(1, ((16 - body) / 4) * 0.5 + Math.min(1, textPerScreen / 60) * 0.5),
  );
  const headFamilies = s.elements.filter((e) => /^h[1-3]$/.test(e.tag)).map((e) => e.fontFamily);
  const serif = headFamilies.length
    ? headFamilies.filter(isSerifFamily).length / headFamilies.length
    : 0;
  const hsl = accent ? rgbToHsl(accent) : null;
  return {
    darkness: 1 - luminance(canvas),
    accentHue: hsl ? hsl.h : null,
    accentSat: hsl ? hsl.s : 0,
    radius,
    density,
    serif,
  };
}

/**
 * Pick the best-matching taste. Ties break by list order, so the result is deterministic.
 * `exclude` lets callers skip a taste (e.g. the page already is that taste).
 */
export function surpriseMe(
  features: StyleFeatures,
  tastes: Taste[],
  exclude: string[] = [],
): Taste {
  const v = styleVector(features);
  let pick: Taste | null = null;
  let best = -Infinity;
  for (const t of tastes) {
    if (exclude.includes(t.id)) continue;
    const sim = cosine(v, t.vector);
    if (sim > best + 1e-9) {
      best = sim;
      pick = t;
    }
  }
  if (!pick) throw new Error('surpriseMe: no tastes to choose from');
  return pick;
}
