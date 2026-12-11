/**
 * Refine sliders (section 20, step 4). Each runs from -1 to 1; 0 leaves the brand unchanged.
 * warmCool: -1 warm .. +1 cool. denseAiry: -1 dense .. +1 airy. sharpRound: -1 sharp .. +1 round.
 */
import { hexToOklch, hueDelta, normalizeHue, oklchToHex } from './palette';
import { clamp } from './util';

export interface Sliders {
  warmCool: number;
  denseAiry: number;
  sharpRound: number;
}

export const ZERO_SLIDERS: Sliders = { warmCool: 0, denseAiry: 0, sharpRound: 0 };

/** OKLCH hue the warm end pulls toward (orange) and the cool end (blue). */
export const WARM_HUE = 50;
export const COOL_HUE = 240;
/** Largest hue rotation at the end of the slider, in degrees. */
export const MAX_HUE_SHIFT = 40;

export function normalizeSliders(input: Partial<Sliders> = {}): Sliders {
  const v = (n: number | undefined) =>
    typeof n === 'number' && Number.isFinite(n) ? clamp(n, -1, 1) : 0;
  return {
    warmCool: v(input.warmCool),
    denseAiry: v(input.denseAiry),
    sharpRound: v(input.sharpRound),
  };
}

/** Rotate the seed hue toward warm or cool without passing the target. Lightness and chroma stay. */
export function shiftSeed(seedHex: string, warmCool: number): string {
  const s = clamp(warmCool, -1, 1);
  if (s === 0) return seedHex;
  const c = hexToOklch(seedHex);
  const target = s < 0 ? WARM_HUE : COOL_HUE;
  const d = hueDelta(c.h, target);
  const step = Math.sign(d) * Math.min(Math.abs(d), MAX_HUE_SHIFT * Math.abs(s));
  return oklchToHex({ ...c, h: normalizeHue(c.h + step) });
}

/** Spacing multiplier: 0.7 at dense, 1 at 0, 1.3 at airy. */
export function spacingFactor(denseAiry: number): number {
  return 1 + 0.3 * clamp(denseAiry, -1, 1);
}

/** Radius multiplier: 0.25 at sharp, 1 at 0, 2 at round. */
export function radiusFactor(sharpRound: number): number {
  const s = clamp(sharpRound, -1, 1);
  return s < 0 ? 1 + 0.75 * s : 1 + s;
}
