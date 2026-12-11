import { describe, expect, it } from 'vitest';
import { contrastRatio, hueDistance, parseColor, rgbToHsl } from '@1press/taste/color';
import { checkContrast, contrastExport, contrastPrompt } from '../src/contrast';

describe('checkContrast', () => {
  it('gives 21:1 for black on white', () => {
    const r = checkContrast('#000', '#fff');
    expect(r?.ratio).toBeCloseTo(21, 6);
    expect(r?.ratioText).toBe('21.00');
    expect(r?.aaaNormal).toBe(true);
    expect(r?.nearestAA).toBe('#000000');
  });

  it('fails #777 on white for AA body text, passes large', () => {
    const r = checkContrast('#777777', '#ffffff');
    expect(r).not.toBeNull();
    if (!r) return;
    expect(r.ratio).toBeCloseTo(4.48, 2);
    expect(r.ratioText).toBe('4.47');
    expect(r.aaNormal).toBe(false);
    expect(r.aaLarge).toBe(true);
    expect(r.ui).toBe(true);
    expect(r.aaaLarge).toBe(false);
  });

  it('finds nearest passing colors that pass and stay close', () => {
    const r = checkContrast('#777777', '#ffffff');
    if (!r) throw new Error('null');
    expect(contrastRatio(r.nearestAA, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(r.nearestAAA, '#ffffff')).toBeGreaterThanOrEqual(7);
    const a = parseColor(r.nearestAA);
    if (!a) throw new Error('bad');
    expect(Math.abs(a.r - 0x77)).toBeLessThanOrEqual(4);
    expect(r.nearestUi3).toBe('#777777');
  });

  it('keeps the hue when fixing a colored pair', () => {
    const r = checkContrast('#5b9bff', '#ffffff');
    if (!r) throw new Error('null');
    expect(r.aaNormal).toBe(false);
    expect(contrastRatio(r.nearestAA, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    const h0 = rgbToHsl(parseColor('#5b9bff') ?? { r: 0, g: 0, b: 0 }).h;
    const h1 = rgbToHsl(parseColor(r.nearestAA) ?? { r: 0, g: 0, b: 0 }).h;
    expect(hueDistance(h0, h1)).toBeLessThan(3);
  });

  it('returns null for unparseable input', () => {
    expect(checkContrast('nope', '#fff')).toBeNull();
    expect(contrastExport('#fff', 'var(--x)')).toBeNull();
  });
});

describe('contrastPrompt and contrastExport', () => {
  it('suggests the fix for a failing pair', () => {
    const r = checkContrast('#777', '#fff');
    if (!r) throw new Error('null');
    const p = contrastPrompt(r, '#777', '#fff');
    expect(p).toContain('4.47:1');
    expect(p).toContain(r.nearestAA);
    expect(p).toMatch(/fails WCAG AA/);
  });

  it('says a strong pair passes', () => {
    const r = checkContrast('#1c1b3a', '#f3f2fa');
    if (!r) throw new Error('null');
    expect(contrastPrompt(r, '#1c1b3a', '#f3f2fa')).toMatch(/passes WCAG AA and AAA/);
  });

  it('exports a tiny JSON object', () => {
    expect(contrastExport('#000', 'white')).toEqual({
      text: '#000000',
      background: '#ffffff',
      ratio: 21,
    });
    expect(contrastExport('#777777', '#ffffff')?.ratio).toBe(4.48);
  });
});
