/**
 * Refine (P10-03): pure transforms on a generated brand. Sliders re-derive from the stored base
 * values, so moving a slider back to 0 returns exactly the generated brand.
 */
import type { Brand, BrandPart } from './generate';
import type { Sliders } from './sliders';
import { applySliders, generateBrand } from './generate';

export type { Sliders } from './sliders';
export { normalizeSliders, ZERO_SLIDERS } from './sliders';

/** Set one or more sliders (others keep their current value) and rebuild palette and system. */
export function refine(brand: Brand, sliders: Partial<Sliders>): Brand {
  return applySliders(brand, { ...brand.sliders, ...sliders });
}

/**
 * Regenerate one part with a new variant. `seed` picks the variant (any integer; 0 is the
 * original). Other parts and the sliders stay as they are.
 */
export function regenerate(brand: Brand, part: BrandPart, seed: number): Brand {
  const variant = Math.abs(Math.floor(Number.isFinite(seed) ? seed : 0));
  const next = generateBrand(brand.brief, brand.picks, {
    variants: { ...brand.variants, [part]: variant },
    sliders: brand.sliders,
  });
  return next;
}
