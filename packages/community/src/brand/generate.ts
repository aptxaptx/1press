/**
 * Brand builder generation (P10-02): brief and taste picks in, palette, type, logos, voice and a
 * full design system out. Deterministic (same input, same output) and fast (a few milliseconds),
 * so it is the fallback when no Claude key is set and the baseline the AI path refines.
 */
import type { Brief } from './brief';
import type { LogoConcept } from './logo';
import type { Palette } from './palette';
import type { RadiusScale, SpacingScale } from './system';
import type { Sliders } from './sliders';
import type { TypeSystem } from './type';
import type { Voice } from './voice';
import type { DesignSystem } from '../systems';
import { buildLogos } from './logo';
import { buildPalette, seedColorFor } from './palette';
import { BASE_SPACING, baseRadius, buildSystem, scaleRadius, scaleSpacing } from './system';
import { normalizeSliders, radiusFactor, shiftSeed, spacingFactor } from './sliders';
import { buildType } from './type';
import { buildVoice } from './voice';

/** Tokens pulled from the 5 to 10 patterns or systems the user picked (section 20, step 2). */
export interface TastePicks {
  /** pattern or system ids, kept for the brands.taste_pick_ids column */
  ids?: string[];
  /** hex colors from the picks' tokens; chromatic ones bias the palette hue */
  colors?: string[];
}

export type BrandPart = 'palette' | 'type' | 'logo' | 'voice';

export type Variants = Record<BrandPart, number>;

export const ZERO_VARIANTS: Variants = { palette: 0, type: 0, logo: 0, voice: 0 };

export interface GenerateOptions {
  sliders?: Partial<Sliders>;
  variants?: Partial<Variants>;
}

export interface Brand {
  brief: Brief;
  picks: TastePicks;
  variants: Variants;
  sliders: Sliders;
  /** Values before sliders, so refine is a pure function of (base, sliders). */
  base: { seed: string; spacing: SpacingScale; radius: RadiusScale };
  palette: Palette;
  type: TypeSystem;
  logos: LogoConcept[];
  voice: Voice;
  /** Conforms to DesignSystem in ../systems; validateSystem(brand.system).ok is true. */
  system: DesignSystem;
}

function cleanVariants(v: Partial<Variants> = {}): Variants {
  const n = (x: number | undefined) =>
    typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.floor(x)) : 0;
  return { palette: n(v.palette), type: n(v.type), logo: n(v.logo), voice: n(v.voice) };
}

/** Apply sliders to the base values of a brand and rebuild the palette and system. */
export function applySliders(
  brand: Omit<Brand, 'palette' | 'system' | 'sliders'> & Partial<Pick<Brand, 'palette'>>,
  input: Partial<Sliders>,
): Brand {
  const sliders = normalizeSliders(input);
  const palette = buildPalette(shiftSeed(brand.base.seed, sliders.warmCool));
  const spacing = scaleSpacing(brand.base.spacing, spacingFactor(sliders.denseAiry));
  const radius = scaleRadius(brand.base.radius, radiusFactor(sliders.sharpRound));
  const system = buildSystem({
    brief: brand.brief,
    palette,
    type: brand.type,
    voice: brand.voice,
    spacing,
    radius,
  });
  return {
    brief: brand.brief,
    picks: brand.picks,
    variants: brand.variants,
    sliders,
    base: brand.base,
    palette,
    type: brand.type,
    logos: brand.logos,
    voice: brand.voice,
    system,
  };
}

/** Generate a complete brand. The brief should already pass validateBrief. */
export function generateBrand(
  brief: Brief,
  picks: TastePicks = {},
  opts: GenerateOptions = {},
): Brand {
  const variants = cleanVariants(opts.variants);
  const seed = seedColorFor(brief, { pickColors: picks.colors, variant: variants.palette });
  const type = buildType(brief, variants.type);
  const logos = buildLogos(brief.name, {
    fontFamily: type.pairing.heading,
    fontWeight: type.pairing.headingWeight,
    variant: variants.logo,
  });
  const voice = buildVoice(brief, variants.voice);
  return applySliders(
    {
      brief,
      picks: { ids: [...(picks.ids ?? [])], colors: [...(picks.colors ?? [])] },
      variants,
      base: { seed, spacing: { ...BASE_SPACING }, radius: baseRadius(brief.feel) },
      type,
      logos,
      voice,
    },
    opts.sliders ?? {},
  );
}
