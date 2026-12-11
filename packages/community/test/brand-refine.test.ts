import { describe, expect, it } from 'vitest';
import type { Brief } from '../src/brand/brief';
import { generateBrand } from '../src/brand/generate';
import { hexToOklch, hueDelta } from '../src/brand/palette';
import { refine, regenerate } from '../src/brand/refine';
import { COOL_HUE, radiusFactor, shiftSeed, spacingFactor, WARM_HUE } from '../src/brand/sliders';
import { validateSystem } from '../src/systems';

const brief: Brief = {
  name: 'Tally',
  whatItDoes: 'Tracks shared expenses for small teams',
  audience: 'founders',
  feel: ['calm', 'precise', 'friendly'],
  avoid: [],
};

const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

describe('slider math', () => {
  it('maps the ends of each slider', () => {
    expect(spacingFactor(0)).toBe(1);
    expect(spacingFactor(1)).toBeCloseTo(1.3);
    expect(spacingFactor(-1)).toBeCloseTo(0.7);
    expect(radiusFactor(0)).toBe(1);
    expect(radiusFactor(1)).toBe(2);
    expect(radiusFactor(-1)).toBeCloseTo(0.25);
  });
  it('shifts hue toward warm and cool without overshooting', () => {
    const seed = '#5b45e0';
    const h = hexToOklch(seed).h;
    const warm = hexToOklch(shiftSeed(seed, -1)).h;
    const cool = hexToOklch(shiftSeed(seed, 1)).h;
    expect(Math.abs(hueDelta(warm, WARM_HUE))).toBeLessThan(Math.abs(hueDelta(h, WARM_HUE)));
    expect(Math.abs(hueDelta(cool, COOL_HUE))).toBeLessThan(Math.abs(hueDelta(h, COOL_HUE)));
    expect(shiftSeed(seed, 0)).toBe(seed);
    // A seed already at the cool hue stays there.
    const blue = shiftSeed(shiftSeed(seed, 1), 1);
    expect(Math.abs(hueDelta(hexToOklch(blue).h, COOL_HUE))).toBeLessThanOrEqual(
      Math.abs(hueDelta(cool, COOL_HUE)) + 1,
    );
  });
});

describe('refine', () => {
  const brand = generateBrand(brief);

  it('zero sliders are the identity', () => {
    expect(refine(brand, { warmCool: 0, denseAiry: 0, sharpRound: 0 })).toEqual(brand);
  });

  it('warm moves the accent hue toward warm, cool toward cool, keeping contrast', () => {
    const base = brand.palette.hue;
    const warm = refine(brand, { warmCool: -1 });
    const cool = refine(brand, { warmCool: 1 });
    expect(Math.abs(hueDelta(warm.palette.hue, WARM_HUE))).toBeLessThan(
      Math.abs(hueDelta(base, WARM_HUE)),
    );
    expect(Math.abs(hueDelta(cool.palette.hue, COOL_HUE))).toBeLessThanOrEqual(
      Math.abs(hueDelta(base, COOL_HUE)),
    );
    for (const b of [warm, cool]) {
      b.palette.checks.forEach((c) => expect(c.ratio).toBeGreaterThanOrEqual(4.5));
      expect(validateSystem(b.system).errors).toEqual([]);
    }
  });

  it('airy increases spacing and dense decreases it, on the 4px grid', () => {
    const airy = refine(brand, { denseAiry: 1 }).system.tokens.spacing.scale;
    const dense = refine(brand, { denseAiry: -1 }).system.tokens.spacing.scale;
    const base = brand.system.tokens.spacing.scale;
    expect(sum(airy)).toBeGreaterThan(sum(base));
    expect(sum(dense)).toBeLessThan(sum(base));
    for (const s of [airy, dense]) Object.values(s).forEach((v) => expect(v % 4).toBe(0));
  });

  it('round increases radius and sharp decreases it; pills stay pills', () => {
    const round = refine(brand, { sharpRound: 1 }).system.tokens.radius;
    const sharp = refine(brand, { sharpRound: -1 }).system.tokens.radius;
    const base = brand.system.tokens.radius;
    expect(round.control).toBeGreaterThan(base.control!);
    expect(round.card).toBeGreaterThan(base.card!);
    expect(sharp.control).toBeLessThan(base.control!);
    expect(round.pill).toBe(9999);
    expect(sharp.pill).toBe(9999);
  });

  it('is reversible: moving back to 0 restores the brand', () => {
    const moved = refine(refine(brand, { warmCool: 0.6, denseAiry: -0.4 }), { sharpRound: 0.8 });
    expect(moved.sliders).toEqual({ warmCool: 0.6, denseAiry: -0.4, sharpRound: 0.8 });
    expect(refine(moved, { warmCool: 0, denseAiry: 0, sharpRound: 0 })).toEqual(brand);
  });

  it('clamps out-of-range sliders', () => {
    expect(refine(brand, { warmCool: 5 }).sliders.warmCool).toBe(1);
    expect(refine(brand, { denseAiry: Number.NaN }).sliders.denseAiry).toBe(0);
  });
});

describe('regenerate', () => {
  const brand = refine(generateBrand(brief), { denseAiry: 0.5 });

  it('changes only the chosen part and keeps sliders', () => {
    const p = regenerate(brand, 'palette', 1);
    expect(p.palette.seed).not.toBe(brand.palette.seed);
    expect(p.type).toEqual(brand.type);
    expect(p.voice).toEqual(brand.voice);
    expect(p.logos).toEqual(brand.logos);
    expect(p.sliders).toEqual(brand.sliders);
    expect(p.variants.palette).toBe(1);

    const l = regenerate(brand, 'logo', 3);
    expect(l.logos).not.toEqual(brand.logos);
    expect(l.palette).toEqual(brand.palette);

    const t = regenerate(brand, 'type', 1);
    expect(t.type.pairing.id).not.toBe(brand.type.pairing.id);

    const v = regenerate(brand, 'voice', 2);
    expect(v.palette).toEqual(brand.palette);
  });

  it('is deterministic and seed 0 restores the original part', () => {
    expect(regenerate(brand, 'palette', 2)).toEqual(regenerate(brand, 'palette', 2));
    expect(regenerate(regenerate(brand, 'palette', 2), 'palette', 0)).toEqual(brand);
  });
});
