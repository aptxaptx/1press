/**
 * Taste DNA (P2-09, section 16): any public website's palette, type, rhythm and a one-line
 * taste summary, plus its nearest built-in taste and taste score. Cached in taste_dna, one row
 * per domain.
 */
import { db, type Sql } from '@1press/db';
import {
  contrastRatio,
  isNeutral,
  parseColor,
  rgbDistance,
  rgbToHsl,
  toHex,
  type RGBA,
} from '@1press/taste/color';
import {
  BUILTIN_TASTES,
  isSerifFamily,
  sampleToFeatures,
  surpriseMe,
  type StyleFeatures,
} from '@1press/taste/press/index';
import { scorePage } from '@1press/taste/press/score';
import type { PageSample } from '@1press/taste/sample';
import { callClaude, isAiLive, MODELS } from './ai';
import { CaptureError, captureUrl } from './capture';
import { checkBudget, MAX_ATTEMPTS } from './pipeline';
import { UnsafeUrlError, type Lookup } from './safe-url';
import { dnaPaths, putFile } from './storage';

export type ColorRole =
  'canvas' | 'surface' | 'ink' | 'muted' | 'accent' | 'accent-2' | 'neutral' | 'color';

export interface DnaColor {
  hex: string;
  role: ColorRole;
  /** Share of painted area among the top colors, 0..1. */
  share: number;
}

export interface DnaType {
  head: { family: string; weight: number; serif: boolean };
  body: { family: string; weight: number; serif: boolean };
  /** Font sizes in px, most used first, at most 8. */
  sizes: number[];
  weights: number[];
}

export interface DnaRhythm {
  grid: 4 | 8 | null;
  radius: number;
  pill: boolean;
  density: 'compact' | 'regular' | 'airy';
}

const firstFamily = (f: string) =>
  (f.split(',')[0] ?? '').replace(/["']/g, '').trim() || 'system-ui';

interface Swatch {
  c: RGBA;
  area: number;
  kind: 'bg' | 'text';
  interactive: number;
}

function addSwatch(
  list: Swatch[],
  c: RGBA,
  area: number,
  kind: Swatch['kind'],
  interactive: boolean,
) {
  const hit = list.find((s) => s.kind === kind && rgbDistance(s.c, c) < 14);
  if (hit) {
    hit.area += area;
    hit.interactive += interactive ? 1 : 0;
  } else list.push({ c, area, kind, interactive: interactive ? 1 : 0 });
}

/** Top colors by painted area (backgrounds) and text coverage, with role guesses. */
export function dnaPalette(sample: PageSample, max = 6): DnaColor[] {
  const swatches: Swatch[] = [];
  const area = (e: PageSample['elements'][number]) => Math.max(0, e.box.w) * Math.max(0, e.box.h);
  for (const e of sample.elements) {
    const bg = parseColor(e.backgroundColor);
    if (bg && bg.a >= 0.9) addSwatch(swatches, bg, area(e), 'bg', e.interactive);
    if (e.text) {
      const fg = parseColor(e.color);
      if (fg && fg.a >= 0.5)
        addSwatch(
          swatches,
          fg,
          e.text.length * e.fontSize * e.fontSize * 0.6,
          'text',
          e.interactive,
        );
    }
  }
  if (swatches.length === 0) return [{ hex: '#ffffff', role: 'canvas', share: 1 }];
  const bgs = swatches.filter((s) => s.kind === 'bg').sort((a, b) => b.area - a.area);
  const texts = swatches.filter((s) => s.kind === 'text').sort((a, b) => b.area - a.area);
  const picked: { s: Swatch; role: ColorRole }[] = [];
  const take = (s: Swatch | undefined, role: ColorRole) => {
    if (!s || picked.some((p) => rgbDistance(p.s.c, s.c) < 14)) return;
    picked.push({ s, role });
  };
  const neutralBgs = bgs.filter((s) => isNeutral(s.c));
  const canvas = neutralBgs[0] ?? bgs[0];
  take(canvas, 'canvas');
  // Ink and muted must read on the canvas; white text on a dark hero is not the page's ink.
  const readable = (s: Swatch, min: number) => !canvas || contrastRatio(s.c, canvas.c) >= min;
  const neutralTexts = texts.filter((s) => isNeutral(s.c, 0.2));
  take(neutralTexts.find((s) => readable(s, 4.5)) ?? texts.find((s) => readable(s, 4.5)), 'ink');
  const accents = swatches
    .filter((s) => !isNeutral(s.c))
    .sort((a, b) => b.interactive * 1e9 + b.area - (a.interactive * 1e9 + a.area));
  take(accents[0], 'accent');
  // A surface sits close to the canvas (a card or panel), not a dark footer band on a light page.
  take(
    neutralBgs.slice(1).find((s) => canvas && contrastRatio(s.c, canvas.c) < 1.35),
    'surface',
  );
  take(
    neutralTexts.find((s) => readable(s, 2.5) && !picked.some((p) => rgbDistance(p.s.c, s.c) < 14)),
    'muted',
  );
  take(accents[1], 'accent-2');
  for (const s of [...bgs, ...texts]) {
    if (picked.length >= max) break;
    take(s, isNeutral(s.c) ? 'neutral' : 'color');
  }
  const chosen = picked.slice(0, max);
  const total = chosen.reduce((sum, p) => sum + p.s.area, 0) || 1;
  return chosen.map((p) => ({
    hex: toHex(p.s.c),
    role: p.role,
    share: Number((p.s.area / total).toFixed(3)),
  }));
}

function mostCommon<T>(values: [T, number][]): T | undefined {
  const m = new Map<T, number>();
  for (const [v, w] of values) m.set(v, (m.get(v) ?? 0) + w);
  return [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

export function dnaType(sample: PageSample): DnaType {
  const textEls = sample.elements.filter((e) => e.text);
  const heads = textEls.filter((e) => /^h[1-3]$/.test(e.tag));
  const bodies = textEls.filter((e) => /^(p|li|span|a|td|dd|label)$/.test(e.tag));
  const pick = (els: typeof textEls, fallback: typeof textEls) => {
    const list = els.length ? els : fallback;
    const fam =
      mostCommon(list.map((e) => [e.fontFamily, e.text.length] as [string, number])) ?? 'system-ui';
    const weight =
      mostCommon(
        list
          .filter((e) => e.fontFamily === fam)
          .map((e) => [e.fontWeight, e.text.length] as [number, number]),
      ) ?? 400;
    return { family: firstFamily(fam), weight, serif: isSerifFamily(fam) };
  };
  const sizeCount = new Map<number, number>();
  const weights = new Set<number>();
  for (const e of textEls) {
    const s = Math.round(e.fontSize);
    sizeCount.set(s, (sizeCount.get(s) ?? 0) + e.text.length);
    weights.add(e.fontWeight);
  }
  return {
    head: pick(heads, textEls),
    body: pick(bodies, textEls),
    sizes: [...sizeCount.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([s]) => s),
    weights: [...weights].sort((a, b) => a - b),
  };
}

export function dnaRhythm(sample: PageSample, features: StyleFeatures): DnaRhythm {
  const values: number[] = [];
  for (const e of sample.elements) {
    for (const v of [...e.margin, ...e.padding, e.gap ?? 0])
      if (v > 0 && v < 400) values.push(Math.round(v));
  }
  const share = (n: number) =>
    values.length ? values.filter((v) => v % n === 0).length / values.length : 0;
  const grid = share(8) >= 0.6 ? 8 : share(4) >= 0.6 ? 4 : null;
  const radii = sample.elements.map((e) => e.borderRadius).filter((r) => r > 0);
  const pill = radii.filter((r) => r >= 100).length > radii.length / 3 && radii.length > 0;
  const normal = radii.filter((r) => r < 100).sort((a, b) => a - b);
  const radius = normal.length ? Math.round(normal[Math.floor(normal.length / 2)]!) : 0;
  const density =
    features.density >= 0.6 ? 'compact' : features.density <= 0.3 ? 'airy' : 'regular';
  return { grid, radius, pill, density };
}

const HUES: [number, string][] = [
  [15, 'red'],
  [40, 'orange'],
  [65, 'yellow'],
  [165, 'green'],
  [190, 'teal'],
  [240, 'blue'],
  [285, 'violet'],
  [330, 'pink'],
  [360, 'red'],
];

export function hueName(hex: string): string {
  const c = parseColor(hex);
  if (!c || isNeutral(c)) return 'neutral';
  const h = rgbToHsl(c).h;
  return HUES.find(([max]) => h < max)?.[1] ?? 'red';
}

/** Deterministic one-line summary, e.g. "Light and airy, a serif voice with one green accent and soft 12px corners." */
export function dnaSummary(input: {
  palette: DnaColor[];
  type: DnaType;
  rhythm: DnaRhythm;
  theme: 'light' | 'dark';
}): string {
  const { palette, type, rhythm } = input;
  const canvas = palette.find((p) => p.role === 'canvas');
  const c = canvas ? parseColor(canvas.hex) : null;
  const dark = c
    ? (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255 < 0.4
    : input.theme === 'dark';
  const tone = dark ? 'Dark' : 'Light';
  const feel =
    rhythm.density === 'airy' ? 'airy' : rhythm.density === 'compact' ? 'dense' : 'balanced';
  const voice = type.head.serif
    ? 'a serif voice'
    : type.head.weight >= 700
      ? 'a bold sans voice'
      : 'a clean sans voice';
  const accents = palette.filter((p) => p.role === 'accent' || p.role === 'accent-2');
  const accent =
    accents.length === 0
      ? 'no accent color'
      : accents.length === 1
        ? `one ${hueName(accents[0]!.hex)} accent`
        : `${hueName(accents[0]!.hex)} and ${hueName(accents[1]!.hex)} accents`;
  const corners = rhythm.pill
    ? 'pill-shaped controls'
    : rhythm.radius <= 2
      ? 'square corners'
      : rhythm.radius <= 8
        ? `crisp ${rhythm.radius}px corners`
        : `soft ${rhythm.radius}px corners`;
  return `${tone} and ${feel}, ${voice} with ${accent} and ${corners}.`;
}

export interface DnaRow {
  domain: string;
  attempts: number;
}

export interface DnaOptions {
  sql?: Sql;
  lookup?: Lookup;
  /** Override the captured URL (tests point this at a fixture server). Default https://<domain>/. */
  baseUrl?: string;
}

export function dnaUrl(domain: string, baseUrl?: string): string {
  const tpl = baseUrl ?? process.env.PRESS_DNA_BASE_URL;
  if (tpl) return tpl.includes('{domain}') ? tpl.replace('{domain}', domain) : tpl;
  return `https://${domain}/`;
}

export async function runDna(
  row: DnaRow,
  opts: DnaOptions = {},
): Promise<{ domain: string; status: 'done' | 'queued' | 'failed'; error?: string; ms: number }> {
  const sql = opts.sql ?? db();
  const t0 = Date.now();
  try {
    await sql`update public.taste_dna set status = 'capturing' where domain = ${row.domain}`;
    const cap = await captureUrl(dnaUrl(row.domain, opts.baseUrl), {
      lookup: opts.lookup,
      mobile: false,
    });
    const paths = dnaPaths(row.domain);
    const imageUrl = await putFile(paths.home, cap.desktop);
    await putFile(paths.homeThumb, cap.thumb);
    const features = sampleToFeatures(cap.sample);
    const palette = dnaPalette(cap.sample);
    const type = dnaType(cap.sample);
    const rhythm = dnaRhythm(cap.sample, features);
    const nearest = surpriseMe(features, BUILTIN_TASTES);
    const score = scorePage(cap.sample).score;
    let summary = dnaSummary({ palette, type, rhythm, theme: cap.sample.theme });
    if (isAiLive() && (await checkBudget(sql, 'dna')).live) {
      try {
        const reply = await callClaude({
          feature: 'dna_summary',
          model: MODELS.cheap,
          maxTokens: 200,
          sql,
          content: `Write one plain sentence (max 18 words, no hype, no emoji, no brand names) describing this website's visual taste. Facts: ${JSON.stringify({ palette, type, rhythm })}. Draft: "${summary}"`,
        });
        const line = reply.text
          .replace(/\s+/g, ' ')
          .trim()
          .replace(/^["']|["']$/g, '');
        if (line && line.length <= 200) summary = line;
      } catch (err) {
        console.warn('[dna] summary fell back to template', String(err));
      }
    }
    await sql`update public.taste_dna set status = 'done', error = null,
        palette = ${sql.json(palette as never)}, type = ${sql.json(type as never)}, rhythm = ${sql.json(rhythm as never)},
        summary = ${summary}, score = ${Math.round(score)}, taste_id = ${nearest.id}, image_url = ${imageUrl},
        captured_at = now()
      where domain = ${row.domain}`;
    return { domain: row.domain, status: 'done', ms: Date.now() - t0 };
  } catch (err) {
    const friendly =
      err instanceof CaptureError
        ? err.friendly
        : err instanceof UnsafeUrlError
          ? err.message
          : 'We could not read that site. Try again later.';
    const retryable = !(err instanceof UnsafeUrlError) && row.attempts < MAX_ATTEMPTS;
    const status = retryable ? 'queued' : 'failed';
    console.warn(`[dna] ${row.domain} ${status}`, String(err));
    await sql`update public.taste_dna set status = ${status}, error = ${retryable ? null : friendly} where domain = ${row.domain}`.catch(
      () => undefined,
    );
    return { domain: row.domain, status, error: friendly, ms: Date.now() - t0 };
  }
}
