/**
 * Type generator: a font pairing from a curated list of free fonts (Google Fonts and
 * Fontsource names) chosen by feel words, plus a modular scale on a 4px grid.
 */
import type { Brief } from './brief';
import { hashString, pickAt, toGrid } from './util';

export interface FontPairing {
  id: string;
  heading: string;
  body: string;
  mono: string;
  headingWeight: number;
  bodyWeight: number;
  /** CSS fallback stacks. */
  headingFallback: string;
  bodyFallback: string;
  tags: string[];
  note: string;
}

export interface TypeStep {
  name: TypeStepName;
  size: number;
  lineHeight: number;
  weight: number;
  family: 'heading' | 'body';
}

export type TypeStepName = 'caption' | 'body' | 'lead' | 'h3' | 'h2' | 'h1';

export interface TypeSystem {
  pairing: FontPairing;
  ratio: number;
  base: number;
  scale: TypeStep[];
}

const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

/** Curated free pairings. Tags are matched against the brief's feel words. */
export const FONT_PAIRINGS: FontPairing[] = [
  {
    id: 'fraunces-inter',
    heading: 'Fraunces',
    body: 'Inter',
    mono: 'JetBrains Mono',
    headingWeight: 500,
    bodyWeight: 400,
    headingFallback: SERIF,
    bodyFallback: SANS,
    tags: ['warm', 'friendly', 'calm', 'editorial', 'human', 'cozy', 'soft'],
    note: 'A soft serif for headlines over a plain, readable sans.',
  },
  {
    id: 'instrument-serif-inter',
    heading: 'Instrument Serif',
    body: 'Inter',
    mono: 'JetBrains Mono',
    headingWeight: 400,
    bodyWeight: 400,
    headingFallback: SERIF,
    bodyFallback: SANS,
    tags: ['elegant', 'refined', 'editorial', 'quiet', 'luxury', 'premium'],
    note: 'A narrow, high-contrast serif that stays quiet next to Inter.',
  },
  {
    id: 'space-grotesk-inter',
    heading: 'Space Grotesk',
    body: 'Inter',
    mono: 'JetBrains Mono',
    headingWeight: 500,
    bodyWeight: 400,
    headingFallback: SANS,
    bodyFallback: SANS,
    tags: ['technical', 'modern', 'bold', 'innovative', 'sharp', 'smart'],
    note: 'A geometric grotesque with quirks for headlines, Inter for reading.',
  },
  {
    id: 'bricolage',
    heading: 'Bricolage Grotesque',
    body: 'Bricolage Grotesque',
    mono: 'JetBrains Mono',
    headingWeight: 600,
    bodyWeight: 400,
    headingFallback: SANS,
    bodyFallback: SANS,
    tags: ['playful', 'friendly', 'fun', 'creative', 'welcoming'],
    note: 'One expressive grotesque family carries both roles.',
  },
  {
    id: 'playfair-source-sans',
    heading: 'Playfair Display',
    body: 'Source Sans 3',
    mono: 'Source Code Pro',
    headingWeight: 500,
    bodyWeight: 400,
    headingFallback: SERIF,
    bodyFallback: SANS,
    tags: ['luxury', 'classic', 'elegant', 'luxurious', 'premium'],
    note: 'A classic display serif paired with a humanist sans.',
  },
  {
    id: 'dm-serif-dm-sans',
    heading: 'DM Serif Display',
    body: 'DM Sans',
    mono: 'DM Mono',
    headingWeight: 400,
    bodyWeight: 400,
    headingFallback: SERIF,
    bodyFallback: SANS,
    tags: ['bold', 'confident', 'warm', 'editorial', 'energetic'],
    note: 'A heavy display serif and its matching sans from the same family.',
  },
  {
    id: 'manrope',
    heading: 'Manrope',
    body: 'Manrope',
    mono: 'JetBrains Mono',
    headingWeight: 600,
    bodyWeight: 400,
    headingFallback: SANS,
    bodyFallback: SANS,
    tags: ['minimal', 'calm', 'clean', 'simple', 'clear', 'serene'],
    note: 'One modern sans family; hierarchy comes from size, not style.',
  },
  {
    id: 'sora-inter',
    heading: 'Sora',
    body: 'Inter',
    mono: 'JetBrains Mono',
    headingWeight: 600,
    bodyWeight: 400,
    headingFallback: SANS,
    bodyFallback: SANS,
    tags: ['energetic', 'modern', 'vibrant', 'innovative', 'fresh'],
    note: 'A wide geometric sans for headlines over Inter.',
  },
  {
    id: 'newsreader-inter',
    heading: 'Newsreader',
    body: 'Inter',
    mono: 'IBM Plex Mono',
    headingWeight: 500,
    bodyWeight: 400,
    headingFallback: SERIF,
    bodyFallback: SANS,
    tags: ['serious', 'trustworthy', 'trust', 'honest', 'editorial', 'reliable'],
    note: 'A text serif built for reading, with Inter for interface text.',
  },
  {
    id: 'ibm-plex',
    heading: 'IBM Plex Sans',
    body: 'IBM Plex Sans',
    mono: 'IBM Plex Mono',
    headingWeight: 600,
    bodyWeight: 400,
    headingFallback: SANS,
    bodyFallback: SANS,
    tags: ['technical', 'serious', 'professional', 'precise', 'reliable', 'focused'],
    note: 'An engineered sans family with a matching mono.',
  },
  {
    id: 'lora-nunito-sans',
    heading: 'Lora',
    body: 'Nunito Sans',
    mono: 'JetBrains Mono',
    headingWeight: 500,
    bodyWeight: 400,
    headingFallback: SERIF,
    bodyFallback: SANS,
    tags: ['natural', 'organic', 'gentle', 'calm', 'healthy', 'earthy', 'growth'],
    note: 'A calligraphic serif with a rounded, gentle sans.',
  },
  {
    id: 'outfit',
    heading: 'Outfit',
    body: 'Outfit',
    mono: 'JetBrains Mono',
    headingWeight: 600,
    bodyWeight: 400,
    headingFallback: SANS,
    bodyFallback: SANS,
    tags: ['simple', 'friendly', 'clean', 'playful', 'modern'],
    note: 'A round geometric sans family, friendly without being childish.',
  },
];

/** Rank pairings by feel-word matches; ties broken by a stable hash of the name. */
export function rankPairings(brief: Pick<Brief, 'name' | 'feel'>): FontPairing[] {
  const words = brief.feel.map((w) => w.toLowerCase());
  const scored = FONT_PAIRINGS.map((p) => ({
    p,
    score: words.reduce((s, w, i) => s + (p.tags.includes(w) ? 3 - i * 0.5 : 0), 0),
    tie: hashString(`${brief.name.toLowerCase()}:${p.id}`),
  }));
  scored.sort((a, b) => b.score - a.score || a.tie - b.tie);
  return scored.map((s) => s.p);
}

/** Scale ratio from feel words: tight for calm and minimal, wide for bold and editorial. */
export function ratioFor(feel: string[]): number {
  const words = new Set(feel.map((w) => w.toLowerCase()));
  const wide = ['bold', 'editorial', 'confident', 'luxury', 'elegant', 'loud', 'energetic'];
  const tight = ['calm', 'minimal', 'quiet', 'simple', 'technical', 'precise', 'serene'];
  const w = wide.filter((x) => words.has(x)).length;
  const t = tight.filter((x) => words.has(x)).length;
  if (w > t) return 1.333;
  if (t > w) return 1.2;
  return 1.25;
}

const STEP_NAMES: TypeStepName[] = ['caption', 'body', 'lead', 'h3', 'h2', 'h1'];

/** Modular scale of six sizes from `base`, each snapped to the 4px grid and strictly rising. */
export function buildScale(pairing: FontPairing, ratio: number, base = 16): TypeStep[] {
  const steps: TypeStep[] = [];
  let prev = 0;
  STEP_NAMES.forEach((name, i) => {
    let size = toGrid(base * Math.pow(ratio, i - 1));
    if (size <= prev) size = prev + 4;
    prev = size;
    const heading = i >= 3;
    // Line heights: 1.6 for body, tightening to 1.1 for the largest headline.
    const lineHeight = heading
      ? Math.round((1.3 - (i - 3) * 0.1) * 100) / 100
      : i === 0
        ? 1.5
        : 1.6;
    steps.push({
      name,
      size,
      lineHeight,
      weight: heading ? pairing.headingWeight : pairing.bodyWeight,
      family: heading ? 'heading' : 'body',
    });
  });
  return steps;
}

export function buildType(brief: Pick<Brief, 'name' | 'feel'>, variant = 0): TypeSystem {
  const ranked = rankPairings(brief);
  const pairing = pickAt(ranked.slice(0, 4), variant);
  const ratio = ratioFor(brief.feel);
  return { pairing, ratio, base: 16, scale: buildScale(pairing, ratio, 16) };
}
