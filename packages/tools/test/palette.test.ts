import { describe, expect, it } from 'vitest';
import { contrastRatio } from '@1press/taste/color';
import { RAMP_STEPS } from '../src/types';
import type { Ramp } from '../src/types';
import { hexToOklch } from '../src/oklch';
import {
  brandRamp,
  contrastGrid,
  generatePalette,
  palettePrompt,
  themeIssues,
} from '../src/palette';

const BRANDS = [
  '#5b45e0',
  '#ffcc00',
  '#00ff00',
  '#111111',
  '#e11d48',
  '#0ea5e9',
  '#ffffff',
  '#000000',
  '#808080',
  '#14b8a6',
];

function expectMonotonic(r: Ramp): void {
  const ls = RAMP_STEPS.map((s) => hexToOklch(r[s]).l);
  for (let i = 1; i < ls.length; i++) expect(ls[i]).toBeLessThan(ls[i - 1] ?? 2);
}

describe('generatePalette', () => {
  it.each(BRANDS)('builds complete monotonic ramps for %s', (brand) => {
    const t = generatePalette(brand);
    expect(t.brand).toBe(brand);
    for (const ramp of Object.values(t.ramps)) {
      expect(Object.keys(ramp).sort()).toEqual([...RAMP_STEPS].sort());
      for (const s of RAMP_STEPS) expect(ramp[s]).toMatch(/^#[0-9a-f]{6}$/);
      expectMonotonic(ramp);
    }
    expect(Object.values(t.ramps.brand)).toContain(brand);
  });

  it.each(BRANDS)('meets every contrast requirement for %s', (brand) => {
    const t = generatePalette(brand);
    for (const theme of [t.light, t.dark]) {
      expect(themeIssues(theme)).toEqual([]);
      expect(contrastRatio(theme.ink, theme.canvas)).toBeGreaterThanOrEqual(7);
      expect(contrastRatio(theme.ink, theme.surface)).toBeGreaterThanOrEqual(7);
      expect(contrastRatio(theme.muted, theme.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.accent, theme.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.onAccent, theme.accent)).toBeGreaterThanOrEqual(4.5);
      for (const s of [theme.success, theme.warning, theme.danger]) {
        expect(contrastRatio(s, theme.surface)).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(hexToOklch(t.light.canvas).l).toBeGreaterThan(0.9);
    expect(hexToOklch(t.dark.canvas).l).toBeLessThan(0.25);
  });

  it('keeps the brand color as the light accent when it already passes', () => {
    expect(generatePalette('#5b45e0').light.accent).toBe('#5b45e0');
  });

  it('darkens a light brand for the light accent and keeps its hue', () => {
    const t = generatePalette('#ffcc00');
    expect(t.light.accent).not.toBe('#ffcc00');
    const a = hexToOklch(t.light.accent);
    const b = hexToOklch('#ffcc00');
    expect(Math.abs(a.h - b.h)).toBeLessThan(15);
  });

  it('snaps the input into the step nearest its lightness', () => {
    const { ramp, step } = brandRamp('#5b45e0');
    expect(ramp[step]).toBe('#5b45e0');
    expect(step).toBe('600');
  });

  it('tints neutrals with the brand hue, and leaves gray brands untinted', () => {
    const t = generatePalette('#5b45e0');
    const n = hexToOklch(t.ramps.neutral['500']);
    expect(n.c).toBeGreaterThan(0.005);
    expect(n.c).toBeLessThan(0.025);
    expect(Math.abs(n.h - hexToOklch('#5b45e0').h)).toBeLessThan(10);
    const g = generatePalette('#808080');
    expect(hexToOklch(g.ramps.neutral['500']).c).toBeLessThan(0.003);
    const flat = generatePalette('#5b45e0', { neutralTint: 0 });
    expect(hexToOklch(flat.ramps.neutral['500']).c).toBeLessThan(0.003);
  });

  it('uses semantic hues near green, amber and red', () => {
    const t = generatePalette('#5b45e0');
    expect(hexToOklch(t.ramps.success['500']).h).toBeGreaterThan(130);
    expect(hexToOklch(t.ramps.success['500']).h).toBeLessThan(170);
    expect(hexToOklch(t.ramps.warning['500']).h).toBeGreaterThan(55);
    expect(hexToOklch(t.ramps.warning['500']).h).toBeLessThan(95);
    expect(hexToOklch(t.ramps.danger['500']).h).toBeLessThan(45);
  });

  it('accepts other CSS formats and rejects junk', () => {
    expect(generatePalette('rgb(91, 69, 224)').brand).toBe('#5b45e0');
    expect(() => generatePalette('not a color')).toThrow();
  });
});

describe('contrastGrid', () => {
  it('returns every ordered pair with flags', () => {
    const grid = contrastGrid({ ink: '#000000', canvas: '#ffffff', mid: '#777777' });
    expect(grid).toHaveLength(6);
    const bw = grid.find((p) => p.fg === 'ink' && p.bg === 'canvas');
    expect(bw?.ratio).toBeCloseTo(21, 5);
    expect(bw?.aaa).toBe(true);
    const mid = grid.find((p) => p.fg === 'mid' && p.bg === 'canvas');
    expect(mid?.aa).toBe(false);
    expect(mid?.aaLarge).toBe(true);
  });
});

describe('palettePrompt', () => {
  it('lists exact hex values for both themes in plain words', () => {
    const t = generatePalette('#5b45e0');
    const p = palettePrompt(t);
    expect(p).toContain(t.light.accent);
    expect(p).toContain(t.dark.accent);
    expect(p).toContain(t.dark.canvas);
    expect(p).toContain('Dark theme');
    expect(p).toMatch(/7:1/);
    expect(p).not.toMatch(/stunning|beautiful|amazing|seamless/i);
  });
});
