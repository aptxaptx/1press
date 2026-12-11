/**
 * Screenshot to tokens (CLAUDE.md section 16): extract a palette from raw RGBA pixels with
 * median cut refined by k-means, guess which color plays which role, and seed a palette.
 */
import { contrastRatio, toHex } from '@1press/taste/color';
import type { ColorTokens, ThemeColors, ToolTokens } from './types';
import { rgbToOklch } from './oklch';
import { generatePalette, palettePrompt, themeIssues } from './palette';

export interface Swatch {
  hex: string;
  r: number;
  g: number;
  b: number;
  /** Share of the sampled opaque pixels, 0..1. */
  share: number;
  /** Number of sampled pixels in this cluster. */
  count: number;
  /** OKLCH lightness 0..1 and chroma, for role guessing. */
  lightness: number;
  chroma: number;
}

export interface QuantizeOptions {
  /** Most swatches to return. Default 8. */
  maxColors?: number;
  /** Pixels sampled at most. Default 10000. */
  maxSamples?: number;
  /** Pixels with alpha below this (0..255) are skipped. Default 128. */
  alphaThreshold?: number;
  /** Clusters closer than this in RGB distance are merged. Default 10. */
  mergeDistance?: number;
}

type Px = [number, number, number];

/** Sample opaque pixels on an even grid so at most maxSamples are kept. */
export function samplePixels(
  pixels: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  maxSamples = 10000,
  alphaThreshold = 128,
): Px[] {
  const total = width * height;
  if (total <= 0 || pixels.length < total * 4) return [];
  const stride = Math.max(1, Math.ceil(Math.sqrt(total / maxSamples)));
  const out: Px[] = [];
  for (let y = Math.floor(stride / 2); y < height; y += stride) {
    for (let x = Math.floor(stride / 2); x < width; x += stride) {
      const i = (y * width + x) * 4;
      const a = pixels[i + 3] ?? 0;
      if (a < alphaThreshold) continue;
      out.push([pixels[i] ?? 0, pixels[i + 1] ?? 0, pixels[i + 2] ?? 0]);
    }
  }
  return out;
}

interface Box {
  px: Px[];
  ch: 0 | 1 | 2;
  range: number;
}

function makeBox(px: Px[]): Box {
  const min = [255, 255, 255];
  const max = [0, 0, 0];
  for (const p of px) {
    for (let k = 0; k < 3; k++) {
      const v = p[k] ?? 0;
      if (v < (min[k] ?? 0)) min[k] = v;
      if (v > (max[k] ?? 0)) max[k] = v;
    }
  }
  const ranges = [0, 1, 2].map((k) => (max[k] ?? 0) - (min[k] ?? 0));
  let ch: 0 | 1 | 2 = 0;
  if ((ranges[1] ?? 0) > (ranges[ch] ?? 0)) ch = 1;
  if ((ranges[2] ?? 0) > (ranges[ch] ?? 0)) ch = 2;
  return { px, ch, range: ranges[ch] ?? 0 };
}

/** Split a box at the median of its widest channel, never between two equal values. */
function splitBox(box: Box): [Box, Box] {
  const ch = box.ch;
  const sorted = [...box.px].sort((a, b) => a[ch] - b[ch]);
  const mid = Math.floor(sorted.length / 2);
  let i = mid;
  while (i < sorted.length && sorted[i]?.[ch] === sorted[i - 1]?.[ch]) i++;
  if (i >= sorted.length) {
    i = mid;
    while (i > 0 && sorted[i]?.[ch] === sorted[i - 1]?.[ch]) i--;
  }
  return [makeBox(sorted.slice(0, i)), makeBox(sorted.slice(i))];
}

function mean(px: Px[]): Px {
  let r = 0;
  let g = 0;
  let b = 0;
  for (const p of px) {
    r += p[0];
    g += p[1];
    b += p[2];
  }
  const n = Math.max(1, px.length);
  return [r / n, g / n, b / n];
}

function dist2(a: Px, b: Px): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return dr * dr + dg * dg + db * db;
}

/** Median cut into at most k boxes, returning box means as seeds. */
function medianCut(px: Px[], k: number): Px[] {
  const boxes: Box[] = [makeBox(px)];
  while (boxes.length < k) {
    let pick = -1;
    let bestScore = 0;
    boxes.forEach((b, i) => {
      const score = b.range * b.px.length;
      if (b.range > 0 && b.px.length > 1 && score > bestScore) {
        bestScore = score;
        pick = i;
      }
    });
    if (pick < 0) break;
    const box = boxes[pick];
    if (!box) break;
    const [a, b] = splitBox(box);
    boxes.splice(pick, 1, a, b);
  }
  return boxes.filter((b) => b.px.length > 0).map((b) => mean(b.px));
}

/** A few k-means passes from the given centers. Returns centers and counts, empty ones dropped. */
function kmeans(px: Px[], seeds: Px[], iterations = 6): { center: Px; count: number }[] {
  let centers = seeds.slice();
  let counts: number[] = [];
  for (let it = 0; it < iterations; it++) {
    const sums = centers.map(() => [0, 0, 0]);
    counts = centers.map(() => 0);
    for (const p of px) {
      let best = 0;
      let bestD = Infinity;
      for (let j = 0; j < centers.length; j++) {
        const c = centers[j];
        if (!c) continue;
        const d = dist2(p, c);
        if (d < bestD) {
          bestD = d;
          best = j;
        }
      }
      const s = sums[best];
      if (s) {
        s[0] = (s[0] ?? 0) + p[0];
        s[1] = (s[1] ?? 0) + p[1];
        s[2] = (s[2] ?? 0) + p[2];
      }
      counts[best] = (counts[best] ?? 0) + 1;
    }
    const next: Px[] = centers.map((c, j) => {
      const n = counts[j] ?? 0;
      const s = sums[j];
      return n > 0 && s ? [(s[0] ?? 0) / n, (s[1] ?? 0) / n, (s[2] ?? 0) / n] : c;
    });
    const moved = next.some((c, j) => dist2(c, centers[j] ?? c) > 0.25);
    centers = next;
    if (!moved) break;
  }
  return centers.map((center, j) => ({ center, count: counts[j] ?? 0 })).filter((c) => c.count > 0);
}

/** Merge clusters closer than the given RGB distance, weighting by count. */
function mergeClose(
  clusters: { center: Px; count: number }[],
  distance: number,
): { center: Px; count: number }[] {
  const out = clusters.slice().sort((a, b) => b.count - a.count);
  const d2 = distance * distance;
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i];
        const b = out[j];
        if (!a || !b) continue;
        if (dist2(a.center, b.center) < d2) {
          const n = a.count + b.count;
          a.center = [
            (a.center[0] * a.count + b.center[0] * b.count) / n,
            (a.center[1] * a.count + b.center[1] * b.count) / n,
            (a.center[2] * a.count + b.center[2] * b.count) / n,
          ];
          a.count = n;
          out.splice(j, 1);
          merged = true;
          break outer;
        }
      }
    }
  }
  return out;
}

/**
 * Extract up to maxColors swatches from RGBA pixel data, sorted by share (largest first).
 * Transparent pixels are skipped; a fully transparent image returns an empty list.
 */
export function extractSwatches(
  pixels: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  opts: QuantizeOptions = {},
): Swatch[] {
  const maxColors = Math.max(1, opts.maxColors ?? 8);
  const px = samplePixels(
    pixels,
    width,
    height,
    opts.maxSamples ?? 10000,
    opts.alphaThreshold ?? 128,
  );
  if (px.length === 0) return [];
  // Oversplit, then let k-means and merging settle on the real colors.
  const seeds = medianCut(px, maxColors * 2);
  let clusters = mergeClose(kmeans(px, seeds), opts.mergeDistance ?? 10);
  clusters.sort((a, b) => b.count - a.count);
  if (clusters.length > maxColors) {
    clusters = kmeans(
      px,
      clusters.slice(0, maxColors).map((c) => c.center),
    ).sort((a, b) => b.count - a.count);
  }
  const total = px.length;
  return clusters.map(({ center, count }) => {
    const rgb = { r: Math.round(center[0]), g: Math.round(center[1]), b: Math.round(center[2]) };
    const lch = rgbToOklch(rgb);
    return {
      hex: toHex({ ...rgb, a: 1 }),
      ...rgb,
      share: count / total,
      count,
      lightness: lch.l,
      chroma: lch.c,
    };
  });
}

export interface ColorRoles {
  /** Most common large-area light or dark color. */
  canvas: string | null;
  /** Frequent color with the highest contrast against the canvas. */
  ink: string | null;
  /** Most saturated swatch with a meaningful share. */
  accent: string | null;
  /** Neutral secondary text color, readable but softer than ink. */
  muted: string | null;
  /** Neutral border color, close to the canvas. */
  line: string | null;
}

/** OKLCH chroma above which a swatch counts as colorful. */
export const ACCENT_MIN_CHROMA = 0.08;
/** Share a swatch needs to count as meaningful. */
const MIN_SHARE = 0.01;

/** Guess which swatch plays each role on the page. */
export function guessRoles(swatches: Swatch[]): ColorRoles {
  const roles: ColorRoles = { canvas: null, ink: null, accent: null, muted: null, line: null };
  if (swatches.length === 0) return roles;
  const bySize = swatches.slice().sort((a, b) => b.share - a.share);
  const extreme = bySize.find(
    (s) => s.share >= 0.15 && (s.lightness >= 0.85 || s.lightness <= 0.3),
  );
  const canvas = extreme ?? bySize[0];
  if (!canvas) return roles;
  roles.canvas = canvas.hex;

  const rest = bySize.filter((s) => s !== canvas && s.share >= MIN_SHARE);

  let ink: Swatch | null = null;
  for (const s of rest) {
    if (!ink || contrastRatio(s.hex, canvas.hex) > contrastRatio(ink.hex, canvas.hex)) ink = s;
  }
  if (ink && contrastRatio(ink.hex, canvas.hex) >= 3) roles.ink = ink.hex;
  else ink = null;

  let accent: Swatch | null = null;
  for (const s of rest) {
    if (s.chroma <= ACCENT_MIN_CHROMA) continue;
    if (!accent || s.chroma > accent.chroma) accent = s;
  }
  if (accent) roles.accent = accent.hex;

  const neutrals = rest.filter((s) => s !== ink && s !== accent && s.chroma <= ACCENT_MIN_CHROMA);
  const inkRatio = ink ? contrastRatio(ink.hex, canvas.hex) : 21;
  const muted = neutrals.find((s) => {
    const r = contrastRatio(s.hex, canvas.hex);
    return r >= 3 && r < inkRatio;
  });
  if (muted) roles.muted = muted.hex;
  const line = neutrals.find((s) => {
    const r = contrastRatio(s.hex, canvas.hex);
    return s !== muted && r > 1.04 && r < 2;
  });
  if (line) roles.line = line.hex;
  return roles;
}

export interface ScreenshotResult {
  swatches: Swatch[];
  roles: ColorRoles;
  tokens: ToolTokens;
}

/** Fallback brand color when the screenshot has no colorful swatch and no ink. */
const FALLBACK_BRAND = '#5b45e0';

/**
 * Seed the generated theme with the detected canvas, ink, muted and line colors. Each override
 * is kept only when the theme still meets every contrast requirement with it.
 */
function applyRoles(theme: ThemeColors, roles: ColorRoles): ThemeColors {
  let cur = theme;
  const tryOverride = (patch: Partial<ThemeColors>): void => {
    const next = { ...cur, ...patch };
    if (themeIssues(next).length === 0) cur = next;
  };
  if (roles.canvas) tryOverride({ canvas: roles.canvas });
  if (roles.ink) tryOverride({ ink: roles.ink });
  if (roles.muted) tryOverride({ muted: roles.muted });
  if (roles.line) cur = { ...cur, line: roles.line };
  return cur;
}

/** Full screenshot to tokens: swatches, role guesses and a palette seeded from them. */
export function screenshotToTokens(
  pixels: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  opts: QuantizeOptions = {},
): ScreenshotResult {
  const swatches = extractSwatches(pixels, width, height, opts);
  const roles = guessRoles(swatches);
  const color: ColorTokens = generatePalette(roles.accent ?? roles.ink ?? FALLBACK_BRAND);
  const canvas = swatches.find((s) => s.hex === roles.canvas);
  if (canvas && canvas.lightness >= 0.5) color.light = applyRoles(color.light, roles);
  else if (canvas) color.dark = applyRoles(color.dark, roles);
  return { swatches, roles, tokens: { name: 'From screenshot', color } };
}

/** A plain prompt describing the extracted colors and how to apply them. */
export function screenshotPrompt(result: ScreenshotResult): string {
  const { swatches, roles, tokens } = result;
  if (swatches.length === 0) {
    return 'No opaque pixels were found in the screenshot, so no colors could be extracted.';
  }
  const lines = [
    'These colors were extracted from a reference screenshot. Match its look with these exact values.',
    '',
    'Colors found, by share of the screen:',
    ...swatches.map((s) => `- ${s.hex}: ${Math.round(s.share * 100)}%`),
    '',
    'Roles guessed from the screenshot:',
    `- canvas: ${roles.canvas ?? 'not found'}`,
    `- ink: ${roles.ink ?? 'not found'}`,
    `- accent: ${roles.accent ?? 'not found'}`,
    `- muted: ${roles.muted ?? 'not found'}`,
    `- line: ${roles.line ?? 'not found'}`,
  ];
  if (tokens.color) {
    lines.push('', 'A full palette was built from these roles:', '', palettePrompt(tokens.color));
  }
  return lines.join('\n');
}
