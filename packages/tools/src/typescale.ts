import type { TypeStep, TypeTokens } from './types';

/** Classic modular-scale ratios, smallest to largest. */
export const RATIOS = [
  { id: 'minor-second', label: 'Minor second', value: 1.067 },
  { id: 'major-second', label: 'Major second', value: 1.125 },
  { id: 'minor-third', label: 'Minor third', value: 1.2 },
  { id: 'major-third', label: 'Major third', value: 1.25 },
  { id: 'perfect-fourth', label: 'Perfect fourth', value: 1.333 },
  { id: 'augmented-fourth', label: 'Augmented fourth', value: 1.414 },
  { id: 'perfect-fifth', label: 'Perfect fifth', value: 1.5 },
  { id: 'golden', label: 'Golden ratio', value: 1.618 },
] as const;

export type RatioId = (typeof RATIOS)[number]['id'];

export interface FontPair {
  id: string;
  head: string;
  body: string;
  mono: string;
  /** A weight the head family really ships. */
  headWeight: number;
  note: string;
}

/** Curated pairings. Every family is free on Google Fonts and Fontsource. */
export const FONT_PAIRS: FontPair[] = [
  {
    id: 'system-sf',
    head: '-apple-system',
    body: '-apple-system',
    mono: 'JetBrains Mono',
    headWeight: 600,
    note: 'System SF stack for headlines and body. Minimal and product-first; the 1press pairing.',
  },
  {
    id: 'fraunces-bricolage',
    head: 'Fraunces',
    body: 'Bricolage Grotesque',
    mono: 'JetBrains Mono',
    headWeight: 500,
    note: 'Soft humanist serif over a friendly grotesque. Warm and calm.',
  },
  {
    id: 'inter-tight-inter',
    head: 'Inter Tight',
    body: 'Inter',
    mono: 'JetBrains Mono',
    headWeight: 600,
    note: 'One family, tighter for headlines. Neutral and dense; good for tools and dashboards.',
  },
  {
    id: 'newsreader-inter',
    head: 'Newsreader',
    body: 'Inter',
    mono: 'IBM Plex Mono',
    headWeight: 500,
    note: 'Editorial serif headlines with a plain sans body. Reads like a good publication.',
  },
  {
    id: 'instrument',
    head: 'Instrument Serif',
    body: 'Instrument Sans',
    mono: 'JetBrains Mono',
    headWeight: 400,
    note: 'Condensed display serif with its sister sans. Elegant at large sizes only.',
  },
  {
    id: 'ibm-plex',
    head: 'IBM Plex Serif',
    body: 'IBM Plex Sans',
    mono: 'IBM Plex Mono',
    headWeight: 500,
    note: 'A full superfamily with a matching mono. Technical and trustworthy.',
  },
  {
    id: 'space-grotesk-plex',
    head: 'Space Grotesk',
    body: 'IBM Plex Sans',
    mono: 'Space Mono',
    headWeight: 500,
    note: 'Quirky geometric headlines over a sober body. Suits developer products.',
  },
  {
    id: 'dm',
    head: 'DM Serif Display',
    body: 'DM Sans',
    mono: 'DM Mono',
    headWeight: 400,
    note: 'High-contrast serif with a low-contrast geometric sans. Friendly consumer feel.',
  },
  {
    id: 'source',
    head: 'Source Serif 4',
    body: 'Source Sans 3',
    mono: 'Source Code Pro',
    headWeight: 600,
    note: 'Adobe superfamily built to pair. Quiet and very readable at length.',
  },
  {
    id: 'playfair-lato',
    head: 'Playfair Display',
    body: 'Lato',
    mono: 'Roboto Mono',
    headWeight: 600,
    note: 'Classic contrast serif with a warm sans. Use sparingly; the serif is loud.',
  },
  {
    id: 'manrope',
    head: 'Manrope',
    body: 'Manrope',
    mono: 'JetBrains Mono',
    headWeight: 700,
    note: 'A single modern grotesque for everything. Clean and consistent.',
  },
];

export interface TypeScaleOptions {
  /** Body size in px. Default 16. */
  base?: number;
  /** A ratio value or a RATIOS id. Default 1.25 (major third). */
  ratio?: number | RatioId;
  /** Number of steps, 2 to 10. Default 6. */
  steps?: number;
  /** A FONT_PAIRS id. Ignored when families is given. Default system-sf. */
  pair?: string;
  families?: { head: string; body: string; mono?: string; headWeight?: number };
  /** Round sizes to a multiple of this many px. Default 1. */
  roundTo?: number;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

export function resolveRatio(ratio: number | RatioId): number {
  if (typeof ratio === 'number') return ratio;
  const found = RATIOS.find((r) => r.id === ratio);
  if (!found) throw new Error(`Unknown ratio: ${ratio}`);
  return found.value;
}

/**
 * Line-height rule.
 * 1. Target: 1.6 up to 16px, 1.5 at 20px, falling linearly to 1.15 at 40px and 1.1 at 56px and up.
 * 2. Allowed band: body sizes (20px and under) 1.5 to 1.6; larger sizes target plus or minus 0.08.
 * 3. Snap: try the line box (size x line height) on the 4px grid, below and above the target.
 *    Use the grid value closest to the target that stays inside the band; if neither does,
 *    keep the unsnapped target. The result is rounded to 2 decimals.
 */
export function lineHeightFor(size: number): number {
  let target: number;
  if (size <= 16) target = 1.6;
  else if (size <= 20) target = 1.6 - ((size - 16) / 4) * 0.1;
  else if (size <= 40) target = 1.5 - ((size - 20) / 20) * 0.35;
  else if (size <= 56) target = 1.15 - ((size - 40) / 16) * 0.05;
  else target = 1.1;
  const [lo, hi] = size <= 20 ? [1.5, 1.6] : [target - 0.08, target + 0.08];
  const raw = size * target;
  const candidates = [Math.floor(raw / 4) * 4, Math.ceil(raw / 4) * 4]
    .filter((px) => px > 0)
    .map((px) => px / size)
    .filter((lh) => lh >= lo - 1e-9 && lh <= hi + 1e-9)
    .sort((a, b) => Math.abs(a - target) - Math.abs(b - target));
  return round2(candidates[0] ?? target);
}

function useLabels(n: number): string[] {
  const low = ['caption', 'body', 'lead'].slice(0, n);
  const rest = n - low.length;
  const top = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7'].slice(0, rest).reverse();
  return [...low, ...top];
}

/** A modular type scale. text-1 is one step below the base, text-2 is the base (body). */
export function generateTypeScale(opts: TypeScaleOptions = {}): TypeTokens {
  const base = opts.base ?? 16;
  const ratio = resolveRatio(opts.ratio ?? 1.25);
  const count = Math.min(10, Math.max(2, Math.round(opts.steps ?? 6)));
  const roundTo = opts.roundTo && opts.roundTo > 0 ? opts.roundTo : 1;
  if (!(base > 0) || !(ratio > 1)) throw new Error('base must be positive and ratio above 1');

  const pair =
    FONT_PAIRS.find((p) => p.id === (opts.pair ?? 'system-sf')) ?? FONT_PAIRS[0]!;
  const fam = opts.families;
  const labels = useLabels(count);

  const steps: TypeStep[] = [];
  for (let i = 0; i < count; i++) {
    const exact = base * ratio ** (i - 1);
    const size = Math.max(roundTo, Math.round(exact / roundTo) * roundTo);
    steps.push({
      name: `text-${i + 1}`,
      size,
      lineHeight: lineHeightFor(size),
      use: labels[i] ?? `h${count - i}`,
    });
  }

  return {
    headFamily: fam?.head ?? pair.head,
    bodyFamily: fam?.body ?? pair.body,
    monoFamily: fam?.mono ?? (fam ? 'JetBrains Mono' : pair.mono),
    headWeight: fam?.headWeight ?? (fam ? 500 : pair.headWeight),
    bodyWeight: 400,
    strongWeight: 600,
    base,
    ratio,
    steps,
  };
}

/** Plain-language warnings against the taste standard (about 4 sizes, 2 weights, readable body). */
export function typeAdvice(tokens: TypeTokens): string[] {
  const out: string[] = [];
  if (tokens.steps.length > 6) {
    out.push(
      `${tokens.steps.length} sizes is a lot. Most good screens use about 4; keep 6 at most.`,
    );
  }
  if (tokens.ratio < 1.1) {
    out.push(
      `A ratio of ${tokens.ratio} is too flat. Headings will barely stand out from body text; try 1.2 or more.`,
    );
  }
  if (tokens.ratio > 1.6) {
    out.push(
      `A ratio of ${tokens.ratio} is too jumpy for a ${tokens.base}px body. The top sizes get huge fast; try 1.25 to 1.5.`,
    );
  }
  if (tokens.base < 14) {
    out.push(`A ${tokens.base}px body is hard to read. Use 14px at least, 16px for reading.`);
  }
  const smallest = tokens.steps[0];
  if (smallest && smallest.size < 12) {
    out.push(
      `The smallest size is ${smallest.size}px. Captions under 12px are hard to read; raise the base or the ratio.`,
    );
  }
  if (tokens.headFamily === tokens.bodyFamily) {
    const weights = new Set([tokens.headWeight, tokens.bodyWeight, tokens.strongWeight]);
    if (weights.size > 2) {
      out.push(
        `Headings at ${tokens.headWeight} add a third weight to ${tokens.bodyFamily}. Two weights are enough; set headings to ${tokens.strongWeight}.`,
      );
    }
  }
  return out;
}

/** A prompt a builder pastes into an AI coding tool. */
export function typePrompt(tokens: TypeTokens): string {
  const lines = tokens.steps.map((s) => `- --${s.name}: ${s.size}px / ${s.lineHeight} (${s.use})`);
  return [
    `Use this type system everywhere.`,
    `Headlines: ${tokens.headFamily} at weight ${tokens.headWeight}. Body: ${tokens.bodyFamily} at ${tokens.bodyWeight}, ${tokens.strongWeight} for emphasis. Code: ${tokens.monoFamily}.`,
    `Self-host the fonts (Fontsource or next/font) and preload them.`,
    `Type scale, base ${tokens.base}px, ratio ${tokens.ratio}, as CSS variables (size / line height):`,
    ...lines,
    `Rules: use only these sizes and these two body weights; about 4 sizes per screen; one clear headline per screen; body text never below ${Math.max(14, tokens.steps[0]?.size ?? 14)}px; keep line length near 60 to 75 characters.`,
  ].join('\n');
}
