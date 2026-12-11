import { describe, expect, it } from 'vitest';
import { generateSpacing, onGrid, snapToGrid, spacingPrompt } from '../src/spacing';

describe('generateSpacing', () => {
  it('builds a 4px scale on the grid', () => {
    const t = generateSpacing({ grid: 4 });
    expect(Object.values(t.space)).toEqual([4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96]);
    expect(t.space['space-1']).toBe(4);
    for (const v of Object.values(t.space)) expect(onGrid(v, 4)).toBe(true);
  });
  it('builds an 8px scale on the grid', () => {
    const t = generateSpacing({ grid: 8 });
    expect(Object.keys(t.space)).toHaveLength(10);
    for (const v of Object.values(t.space)) expect(onGrid(v, 8)).toBe(true);
  });
  it('applies radius presets', () => {
    expect(generateSpacing({ radiusStyle: 'sharp' }).radius).toEqual({
      sm: 2,
      md: 4,
      lg: 6,
      pill: 999,
    });
    expect(generateSpacing({ radiusStyle: 'soft' }).radius).toEqual({
      sm: 6,
      md: 10,
      lg: 16,
      pill: 999,
    });
    expect(generateSpacing({ radiusStyle: 'round' }).radius).toEqual({
      sm: 10,
      md: 16,
      lg: 24,
      pill: 999,
    });
  });
  it('applies shadow presets as real low-alpha box-shadows', () => {
    expect(generateSpacing({ shadowStyle: 'none' }).shadow).toEqual({
      sm: 'none',
      md: 'none',
      lg: 'none',
    });
    for (const style of ['soft', 'crisp'] as const) {
      const s = generateSpacing({ shadowStyle: style }).shadow;
      for (const v of Object.values(s)) {
        expect(v).toMatch(/^(-?\d+(px)? ){2,3}.*rgba\(/);
        for (const m of v.matchAll(/rgba\([^)]*,\s*([\d.]+)\)/g))
          expect(Number(m[1])).toBeLessThanOrEqual(0.15);
      }
    }
  });
  it('applies motion presets', () => {
    expect(generateSpacing({ motion: 'calm' }).motion.durations).toEqual({
      fast: 150,
      base: 200,
      slow: 250,
    });
    const snappy = generateSpacing({ motion: 'snappy' }).motion;
    expect(snappy.durations).toEqual({ fast: 100, base: 150, slow: 200 });
    expect(snappy.easing.out).toMatch(/^cubic-bezier\(/);
    expect(snappy.easing['in-out']).toMatch(/^cubic-bezier\(/);
  });
  it('returns fresh objects', () => {
    const a = generateSpacing();
    a.radius.sm = 99;
    expect(generateSpacing().radius.sm).toBe(6);
  });
});

describe('grid helpers and prompt', () => {
  it('checks and snaps to the grid', () => {
    expect(onGrid(12, 4)).toBe(true);
    expect(onGrid(12, 8)).toBe(false);
    expect(snapToGrid(13, 4)).toBe(12);
    expect(snapToGrid(13, 8)).toBe(16);
    expect(snapToGrid(1, 8)).toBe(8);
    expect(snapToGrid(0, 4)).toBe(0);
  });
  it('writes a prompt with every token', () => {
    const p = spacingPrompt(generateSpacing({ grid: 8 }));
    expect(p).toContain('8px spacing grid');
    expect(p).toContain('--space-10: 128px');
    expect(p).toContain('--radius-pill: 999px');
    expect(p).toContain('--duration-base: 200ms');
    expect(p).toContain('reduced-motion');
  });
});
