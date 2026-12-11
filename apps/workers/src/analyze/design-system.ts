/**
 * Design system extraction from computed styles (CLAUDE.md section 21, step 4). Input is one
 * or more PageSamples of the same app (light, and optionally dark); output is the
 * DesignSystem stored in app_versions.design_system. Pure and deterministic: same input, same
 * output, every list sorted.
 */
import type { PageSample, StyleSample } from '@1press/taste';
import {
  chroma,
  composite,
  contrastRatio,
  luminance,
  parseColor,
  rgbDistance,
  toHex,
  type RGBA,
} from '@1press/taste/color';
import type { DesignSystem } from '../types';

type PaletteEntry = DesignSystem['palette'][number];
type Role = PaletteEntry['role'];
type FontEntry = DesignSystem['fonts'][number];

/** Colors closer than this (Euclidean RGB, 0..441) are one palette color. About a 3% step. */
export const COLOR_MERGE_DISTANCE = 12;
/** Chroma at or above this reads as a brand / accent color rather than a neutral. */
export const ACCENT_MIN_CHROMA = 0.2;
const MAX_PALETTE = 12;
const WHITE: RGBA = { r: 255, g: 255, b: 255, a: 1 };

const area = (e: StyleSample): number => Math.max(0, e.box.w) * Math.max(0, e.box.h);
const round = (n: number, step = 1): number => Math.round(n / step) * step;
const r4 = (n: number): number => Math.round(n * 10000) / 10000;

/** Opaque color of a CSS value, translucent values composited over `under` (white if absent). */
function solid(value: string, under?: string): RGBA | null {
  const c = parseColor(value);
  if (!c || c.a === 0) return null;
  if (c.a >= 1) return c;
  if (c.a < 0.35) return null; // faint overlays are not palette colors
  const bg = parseColor(under ?? '') ?? WHITE;
  return composite(c, bg.a < 1 ? composite(bg, WHITE) : bg);
}

interface Cluster {
  color: RGBA;
  hex: string;
  bg: number;
  text: number;
  accent: number;
}

/** Greedy weighted clustering: heaviest colors seed clusters, lighter ones join the nearest. */
class ColorBins {
  private raw = new Map<string, { color: RGBA; bg: number; text: number; accent: number }>();

  add(c: RGBA, kind: 'bg' | 'text' | 'accent', weight: number): void {
    if (weight <= 0) return;
    const hex = toHex(c);
    const cur = this.raw.get(hex) ?? { color: parseColor(hex) as RGBA, bg: 0, text: 0, accent: 0 };
    cur[kind] += weight;
    this.raw.set(hex, cur);
  }

  clusters(bgTotal: number, textTotal: number): Cluster[] {
    const w = (x: { bg: number; text: number }): number =>
      (bgTotal ? x.bg / bgTotal : 0) + (textTotal ? x.text / textTotal : 0);
    const items = [...this.raw.entries()]
      .map(([hex, v]) => ({ hex, ...v }))
      .sort((a, b) => w(b) - w(a) || b.accent - a.accent || a.hex.localeCompare(b.hex));
    const out: Cluster[] = [];
    for (const it of items) {
      const near = out.find((c) => rgbDistance(c.color, it.color) < COLOR_MERGE_DISTANCE);
      if (near) {
        near.bg += it.bg;
        near.text += it.text;
        near.accent += it.accent;
      } else
        out.push({ color: it.color, hex: it.hex, bg: it.bg, text: it.text, accent: it.accent });
    }
    return out;
  }
}

interface ColorStats {
  clusters: Cluster[];
  bgTotal: number;
  textTotal: number;
  accentTotal: number;
}

function colorStats(samples: PageSample[]): ColorStats {
  const bins = new ColorBins();
  let bgTotal = 0;
  let textTotal = 0;
  let accentTotal = 0;
  for (const s of samples) {
    for (const e of s.elements) {
      const a = area(e);
      const own = solid(e.backgroundColor, e.effectiveBackground);
      if (own) {
        bins.add(own, 'bg', a);
        bgTotal += a;
      } else if (e.tag === 'html' || e.tag === 'body') {
        const eff = solid(e.effectiveBackground);
        if (eff) {
          bins.add(eff, 'bg', a);
          bgTotal += a;
        }
      }
      const len = e.text.length;
      const fg = len > 0 ? solid(e.color, e.effectiveBackground) : null;
      if (fg) {
        bins.add(fg, 'text', len);
        textTotal += len;
      }
      if (e.interactive) {
        // Accent evidence: filled interactive controls by area, link text by length.
        if (own && chroma(own) >= ACCENT_MIN_CHROMA) {
          bins.add(own, 'accent', Math.max(a, 1));
          accentTotal += Math.max(a, 1);
        } else if (fg && chroma(fg) >= ACCENT_MIN_CHROMA) {
          bins.add(fg, 'accent', len * 40);
          accentTotal += len * 40;
        }
      }
    }
  }
  // Page canvas: if nothing covers the page, the effective background of the first element.
  if (bgTotal === 0) {
    for (const s of samples) {
      const first = s.elements.find((e) => solid(e.effectiveBackground));
      const eff = first ? solid(first.effectiveBackground) : null;
      if (eff) {
        bins.add(eff, 'bg', s.viewport.width * s.viewport.height);
        bgTotal += s.viewport.width * s.viewport.height;
      }
    }
  }
  return { clusters: bins.clusters(bgTotal, textTotal), bgTotal, textTotal, accentTotal };
}

function borderFromVars(vars: Record<string, string>): RGBA | null {
  const keys = Object.keys(vars)
    .filter(
      (k) =>
        /(border|divider|line|stroke|separator|outline)/i.test(k) && !/width|radius|style/i.test(k),
    )
    .sort();
  for (const k of keys) {
    const c = solid(vars[k] ?? '');
    if (c) return c;
  }
  return null;
}

function buildPalette(samples: PageSample[]): {
  palette: PaletteEntry[];
  background: string | null;
  text: string | null;
} {
  const { clusters, bgTotal, textTotal, accentTotal } = colorStats(samples);
  const share = (c: Cluster): number => {
    const parts = [bgTotal ? c.bg / bgTotal : null, textTotal ? c.text / textTotal : null].filter(
      (x): x is number => x !== null,
    );
    return parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : 0;
  };
  const roles = new Map<string, Role>();
  const byBg = [...clusters]
    .filter((c) => c.bg > 0)
    .sort((a, b) => b.bg - a.bg || a.hex.localeCompare(b.hex));
  const byText = [...clusters]
    .filter((c) => c.text > 0)
    .sort((a, b) => b.text - a.text || a.hex.localeCompare(b.hex));

  const background = byBg[0] ?? null;
  if (background) roles.set(background.hex, 'background');
  const surface = byBg.find(
    (c) =>
      !roles.has(c.hex) && chroma(c.color) < ACCENT_MIN_CHROMA && c.bg / (bgTotal || 1) >= 0.01,
  );
  if (surface) roles.set(surface.hex, 'surface');

  const text = byText.find((c) => !roles.has(c.hex)) ?? null;
  if (text) roles.set(text.hex, 'text');
  if (text && background) {
    const textContrast = contrastRatio(text.color, background.color);
    const muted = byText.find(
      (c) =>
        !roles.has(c.hex) &&
        chroma(c.color) < ACCENT_MIN_CHROMA &&
        c.text / (textTotal || 1) >= 0.02 &&
        contrastRatio(c.color, background.color) < textContrast,
    );
    if (muted) roles.set(muted.hex, 'muted');
  }

  const accents = [...clusters]
    .filter((c) => chroma(c.color) >= ACCENT_MIN_CHROMA && !roles.has(c.hex))
    .sort((a, b) => b.accent - a.accent || share(b) - share(a) || a.hex.localeCompare(b.hex));
  const accent = accents[0];
  if (accent && (accent.accent > 0 || accentTotal === 0)) roles.set(accent.hex, 'accent');

  const entries: PaletteEntry[] = clusters.map((c) => ({
    hex: c.hex,
    role: roles.get(c.hex) ?? 'other',
    share: r4(share(c)),
  }));

  const borderVar = samples
    .map((s) => borderFromVars(s.rootVars))
    .find((c): c is RGBA => c !== null);
  if (borderVar) {
    const hex = toHex(borderVar);
    const hit = entries.find(
      (e) =>
        e.role === 'other' &&
        rgbDistance(parseColor(e.hex) as RGBA, borderVar) < COLOR_MERGE_DISTANCE,
    );
    if (hit) hit.role = 'border';
    else if (
      !entries.some((e) => rgbDistance(parseColor(e.hex) as RGBA, borderVar) < COLOR_MERGE_DISTANCE)
    )
      entries.push({ hex, role: 'border', share: 0 });
  }

  const order: Role[] = ['background', 'surface', 'text', 'muted', 'accent', 'border', 'other'];
  const kept = entries
    .filter((e) => e.role !== 'other' || e.share >= 0.002)
    .sort(
      (a, b) =>
        order.indexOf(a.role) - order.indexOf(b.role) ||
        b.share - a.share ||
        a.hex.localeCompare(b.hex),
    )
    .slice(0, MAX_PALETTE);
  return { palette: kept, background: background?.hex ?? null, text: text?.hex ?? null };
}

const GENERIC = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'system-ui',
  'cursive',
  'fantasy',
  'ui-sans-serif',
  'ui-serif',
  'ui-monospace',
  '-apple-system',
  'blinkmacsystemfont',
  'inherit',
  'initial',
]);

/** First real family of a font-family list, quotes stripped: '"Inter", sans-serif' -> 'Inter'. */
export function normalizeFamily(value: string): string {
  const fams = value
    .split(',')
    .map((f) =>
      f
        .trim()
        .replace(/^["']|["']$/g, '')
        .trim(),
    )
    .filter(Boolean);
  const real = fams.find((f) => !GENERIC.has(f.toLowerCase()));
  return real ?? fams[0] ?? '';
}

const isMonoFamily = (f: string): boolean =>
  /mono|code|consolas|menlo|courier|monaco|fira code|source code/i.test(f);
const MONO_TAGS = new Set(['code', 'pre', 'kbd', 'samp']);
const HEADING_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

function buildFonts(samples: PageSample[]): FontEntry[] {
  const w: Record<FontEntry['role'], Map<string, number>> = {
    heading: new Map(),
    body: new Map(),
    mono: new Map(),
  };
  let total = 0;
  for (const s of samples) {
    for (const e of s.elements) {
      if (!e.text) continue;
      const fam = normalizeFamily(e.fontFamily);
      if (!fam) continue;
      const role: FontEntry['role'] =
        MONO_TAGS.has(e.tag) || isMonoFamily(fam)
          ? 'mono'
          : HEADING_TAGS.has(e.tag)
            ? 'heading'
            : 'body';
      // Headings are short but define the look: weight them by size as well as length.
      const weight =
        role === 'heading' ? e.text.length * Math.max(1, e.fontSize / 16) : e.text.length;
      w[role].set(fam, (w[role].get(fam) ?? 0) + weight);
      total += weight;
    }
  }
  const out: FontEntry[] = [];
  for (const role of ['heading', 'body', 'mono'] as const) {
    const roleTotal = [...w[role].values()].reduce((a, b) => a + b, 0);
    const ranked = [...w[role].entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    ranked
      .filter(([, v], i) => i === 0 || v / roleTotal >= 0.1)
      .slice(0, 2)
      .forEach(([family, v]) => out.push({ family, role, share: r4(total ? v / total : 0) }));
  }
  return out;
}

function buildTypeScale(samples: PageSample[]): DesignSystem['typeScale'] {
  const counts = new Map<number, number>();
  for (const s of samples)
    for (const e of s.elements)
      if (e.text && e.fontSize > 0)
        counts.set(round(e.fontSize, 0.01), (counts.get(round(e.fontSize, 0.01)) ?? 0) + 1);
  const sizes = [...counts.keys()].sort((a, b) => a - b);
  const groups: { size: number; count: number; best: number }[] = [];
  let start = -Infinity;
  for (const size of sizes) {
    const c = counts.get(size) ?? 0;
    const g = groups[groups.length - 1];
    if (g && size - start <= 0.5) {
      g.count += c;
      if (c > g.best) {
        g.best = c;
        g.size = size;
      }
    } else {
      groups.push({ size, count: c, best: c });
      start = size;
    }
  }
  return groups
    .sort((a, b) => b.count - a.count || a.size - b.size)
    .slice(0, 10)
    .map((g) => ({ size: round(g.size, 0.5), count: g.count }))
    .sort((a, b) => a.size - b.size);
}

function buildWeights(samples: PageSample[]): number[] {
  const counts = new Map<number, number>();
  let total = 0;
  for (const s of samples)
    for (const e of s.elements)
      if (e.text) {
        const wt = round(e.fontWeight, 100) || 400;
        counts.set(wt, (counts.get(wt) ?? 0) + e.text.length);
        total += e.text.length;
      }
  return [...counts.entries()]
    .filter(([, c]) => total && c / total >= 0.02)
    .map(([wt]) => wt)
    .sort((a, b) => a - b);
}

function buildSpacing(samples: PageSample[]): DesignSystem['spacing'] {
  const counts = new Map<number, number>();
  let n = 0;
  for (const s of samples)
    for (const e of s.elements)
      for (const v of [...e.margin, ...e.padding, e.gap ?? 0]) {
        const px = Math.round(v);
        if (px <= 0 || px > 256) continue;
        counts.set(px, (counts.get(px) ?? 0) + 1);
        n++;
      }
  if (n === 0) return { base: null, values: [] };
  let on8 = 0;
  let on4 = 0;
  for (const [v, c] of counts) {
    if (v % 8 === 0) on8 += c;
    if (v % 4 === 0) on4 += c;
  }
  const base: 4 | 8 | null = on8 / n >= 0.75 ? 8 : on4 / n >= 0.7 ? 4 : null;
  const values = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, 12)
    .map(([v]) => v)
    .sort((a, b) => a - b);
  return { base, values };
}

/** Pill radii (half the height or more, or huge values) are reported as 9999. */
function buildRadius(samples: PageSample[]): number[] {
  const counts = new Map<number, number>();
  for (const s of samples)
    for (const e of s.elements) {
      if (e.borderRadius <= 0) continue;
      const pill =
        e.borderRadius >= 999 ||
        (e.box.h > 0 && e.borderRadius >= e.box.h / 2 && e.box.w > e.box.h * 1.5);
      const v = pill ? 9999 : round(e.borderRadius, 0.5);
      counts.set(v, (counts.get(v) ?? 0) + 1);
    }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, 8)
    .map(([v]) => v)
    .sort((a, b) => a - b);
}

function buildShadows(samples: PageSample[]): string[] {
  const counts = new Map<string, number>();
  for (const s of samples)
    for (const e of s.elements) {
      const v = e.boxShadow.trim();
      if (!v || v === 'none') continue;
      counts.set(v, (counts.get(v) ?? 0) + 1);
    }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([v]) => v);
}

type Kind = 'button' | 'input' | 'card' | 'nav' | 'link';

function componentKind(e: StyleSample, vpArea: number): Kind | null {
  const role = e.role ?? '';
  if (e.tag === 'nav' || role === 'navigation') return 'nav';
  if (
    ['input', 'textarea', 'select'].includes(e.tag) ||
    ['textbox', 'searchbox', 'combobox'].includes(role)
  )
    return 'input';
  const own = solid(e.backgroundColor, e.effectiveBackground);
  const eff = solid(e.effectiveBackground);
  const filled = !!own && (!eff || rgbDistance(own, eff) >= COLOR_MERGE_DISTANCE);
  if (e.tag === 'button' || role === 'button') return 'button';
  if (e.tag === 'a') {
    const padded = e.padding[1] + e.padding[3] >= 16 && e.padding[0] + e.padding[2] >= 8;
    return filled && padded ? 'button' : 'link';
  }
  if (['div', 'article', 'section', 'li', 'aside'].includes(e.tag)) {
    const a = area(e);
    const lifted = (e.boxShadow && e.boxShadow !== 'none') || filled;
    if (e.borderRadius > 0 && lifted && a >= 6000 && a <= vpArea * 0.6) return 'card';
  }
  return null;
}

function componentSample(e: StyleSample): Record<string, string | number> {
  const bg = solid(e.backgroundColor, e.effectiveBackground);
  const fg = solid(e.color, e.effectiveBackground);
  const out: Record<string, string | number> = {
    background: bg ? toHex(bg) : 'transparent',
    color: fg ? toHex(fg) : '',
    fontFamily: normalizeFamily(e.fontFamily),
    fontSize: round(e.fontSize, 0.5),
    fontWeight: e.fontWeight,
    radius: round(e.borderRadius, 0.5),
    paddingY: Math.round(e.padding[0]),
    paddingX: Math.round(e.padding[1]),
    height: Math.round(e.box.h),
  };
  if (e.boxShadow && e.boxShadow !== 'none') out.shadow = e.boxShadow;
  return out;
}

function buildComponents(samples: PageSample[]): DesignSystem['components'] {
  const groups = new Map<
    Kind,
    Map<string, { n: number; sample: Record<string, string | number> }>
  >();
  const counts = new Map<Kind, number>();
  for (const s of samples) {
    const vpArea = s.viewport.width * s.viewport.height;
    for (const e of s.elements) {
      const kind = componentKind(e, vpArea);
      if (!kind) continue;
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
      const sample = componentSample(e);
      const key = JSON.stringify(sample);
      const g = groups.get(kind) ?? new Map();
      const cur = g.get(key) ?? { n: 0, sample };
      cur.n++;
      g.set(key, cur);
      groups.set(kind, g);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([kind, count]) => {
      const best = [...(groups.get(kind)?.entries() ?? [])].sort(
        (a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]),
      )[0];
      return { kind, count, sample: best ? best[1].sample : {} };
    });
}

/** True when a hex color is dark enough to be a dark-mode canvas. */
export function isDarkHex(hex: string | null): boolean {
  const c = hex ? parseColor(hex) : null;
  return !!c && luminance(c) < 0.18;
}

/**
 * Extract a design system from page samples of one app. Light samples drive the main tokens;
 * if every sample is dark the dark ones do. `dark` is filled from the dark samples when their
 * background differs from the main one.
 */
export function extractDesignSystem(samples: PageSample[]): DesignSystem {
  const light = samples.filter((s) => s.theme === 'light');
  const darkSamples = samples.filter((s) => s.theme === 'dark');
  const main = light.length ? light : darkSamples;
  const { palette, background } = buildPalette(main);

  let dark: DesignSystem['dark'] = null;
  if (light.length && darkSamples.length) {
    const d = buildPalette(darkSamples);
    if (d.background && d.text && d.background !== background)
      dark = { background: d.background, text: d.text };
  } else if (!light.length && darkSamples.length) {
    const bg = palette.find((p) => p.role === 'background')?.hex;
    const tx = palette.find((p) => p.role === 'text')?.hex;
    if (bg && tx) dark = { background: bg, text: tx };
  }

  return {
    palette,
    fonts: buildFonts(main),
    typeScale: buildTypeScale(main),
    weights: buildWeights(main),
    spacing: buildSpacing(main),
    radius: buildRadius(main),
    shadows: buildShadows(main),
    components: buildComponents(main),
    dark,
  };
}
