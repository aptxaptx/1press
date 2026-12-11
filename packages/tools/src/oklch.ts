/**
 * OKLab and OKLCH conversions (Bjorn Ottosson, 2020) with gamut mapping into sRGB.
 * OKLCH gives perceptually even lightness steps, which is what a good color ramp needs.
 */
import { parseColor, toHex } from '@1press/taste/color';

export interface Oklab {
  /** Lightness 0..1 */
  l: number;
  a: number;
  b: number;
}

export interface Oklch {
  /** Lightness 0..1 */
  l: number;
  /** Chroma, 0 for grays, about 0.37 at most inside sRGB */
  c: number;
  /** Hue in degrees 0..360 (0 for grays) */
  h: number;
}

/** Linear sRGB with channels 0..1 (may fall outside 0..1 when out of gamut). */
export interface LinearRgb {
  r: number;
  g: number;
  b: number;
}

function toLinear(channel255: number): number {
  const c = channel255 / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function fromLinear(c: number): number {
  const v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return v * 255;
}

export function linearRgbToOklab({ r, g, b }: LinearRgb): Oklab {
  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;
  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);
  return {
    l: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  };
}

export function oklabToLinearRgb({ l, a, b }: Oklab): LinearRgb {
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;
  const L = l_ * l_ * l_;
  const M = m_ * m_ * m_;
  const S = s_ * s_ * s_;
  return {
    r: 4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    g: -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    b: -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  };
}

/** sRGB channels 0..255 to OKLab. */
export function rgbToOklab(c: { r: number; g: number; b: number }): Oklab {
  return linearRgbToOklab({ r: toLinear(c.r), g: toLinear(c.g), b: toLinear(c.b) });
}

export function oklabToOklch({ l, a, b }: Oklab): Oklch {
  const c = Math.hypot(a, b);
  // Below this chroma the hue is noise; report 0 so grays compare equal.
  if (c < 1e-4) return { l, c: 0, h: 0 };
  let h = (Math.atan2(b, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { l, c, h };
}

export function oklchToOklab({ l, c, h }: Oklch): Oklab {
  const rad = (h * Math.PI) / 180;
  return { l, a: c * Math.cos(rad), b: c * Math.sin(rad) };
}

export function rgbToOklch(c: { r: number; g: number; b: number }): Oklch {
  return oklabToOklch(rgbToOklab(c));
}

/** Parse any CSS color the taste package understands and return OKLCH. Throws when unparseable. */
export function hexToOklch(hex: string): Oklch {
  const c = parseColor(hex);
  if (!c) throw new Error(`Not a color: ${hex}`);
  return rgbToOklch(c);
}

const EPS = 1e-6;

function inGamut(rgb: LinearRgb): boolean {
  return (
    rgb.r >= -EPS &&
    rgb.r <= 1 + EPS &&
    rgb.g >= -EPS &&
    rgb.g <= 1 + EPS &&
    rgb.b >= -EPS &&
    rgb.b <= 1 + EPS
  );
}

/** True when the OKLCH color can be shown in sRGB without clipping. */
export function isInSrgbGamut(color: Oklch): boolean {
  return inGamut(oklabToLinearRgb(oklchToOklab(color)));
}

/**
 * Map an OKLCH color into sRGB by lowering chroma at fixed lightness and hue (binary search).
 * Lightness is clamped to 0..1 first. Returns the in-gamut OKLCH color.
 */
export function gamutMap(color: Oklch): Oklch {
  const l = Math.min(1, Math.max(0, color.l));
  const c = Math.max(0, color.c);
  const h = color.h;
  if (l <= 0) return { l: 0, c: 0, h };
  if (l >= 1) return { l: 1, c: 0, h };
  if (isInSrgbGamut({ l, c, h })) return { l, c, h };
  let lo = 0;
  let hi = c;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (isInSrgbGamut({ l, c: mid, h })) lo = mid;
    else hi = mid;
  }
  return { l, c: lo, h };
}

/** OKLCH to lowercase #rrggbb, gamut mapped by chroma reduction. */
export function oklchToHex(color: Oklch): string {
  const mapped = gamutMap(color);
  const lin = oklabToLinearRgb(oklchToOklab(mapped));
  const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
  return toHex({
    r: fromLinear(clamp01(lin.r)),
    g: fromLinear(clamp01(lin.g)),
    b: fromLinear(clamp01(lin.b)),
    a: 1,
  });
}

/** Format as a CSS oklch() string, e.g. "oklch(52.1% 0.214 280.3)". */
export function formatOklch({ l, c, h }: Oklch): string {
  return `oklch(${(l * 100).toFixed(1)}% ${c.toFixed(3)} ${h.toFixed(1)})`;
}
