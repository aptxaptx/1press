import { describe, expect, it } from 'vitest';
import { parseColor } from '@1press/taste/color';
import { gamutMap, hexToOklch, isInSrgbGamut, oklchToHex, rgbToOklab } from '../src/oklch';

function channelDiff(a: string, b: string): number {
  const x = parseColor(a);
  const y = parseColor(b);
  if (!x || !y) throw new Error('bad color');
  return Math.max(Math.abs(x.r - y.r), Math.abs(x.g - y.g), Math.abs(x.b - y.b));
}

describe('oklch', () => {
  it('maps white and black to the lightness ends', () => {
    const w = hexToOklch('#ffffff');
    const k = hexToOklch('#000000');
    expect(w.l).toBeCloseTo(1, 4);
    expect(w.c).toBeLessThan(1e-3);
    expect(k.l).toBeCloseTo(0, 6);
    expect(k.c).toBe(0);
  });

  it('matches reference OKLab values for sRGB red', () => {
    const lab = rgbToOklab({ r: 255, g: 0, b: 0 });
    expect(lab.l).toBeCloseTo(0.628, 3);
    expect(lab.a).toBeCloseTo(0.2249, 3);
    expect(lab.b).toBeCloseTo(0.1258, 3);
  });

  it('round-trips colors within 1/255', () => {
    const samples = [
      '#5b45e0',
      '#ffcc00',
      '#00ff00',
      '#111111',
      '#e11d48',
      '#0ea5e9',
      '#ffffff',
      '#000000',
      '#808080',
      '#1c1b3a',
      '#f3f2fa',
    ];
    for (const hex of samples) {
      expect(channelDiff(oklchToHex(hexToOklch(hex)), hex)).toBeLessThanOrEqual(1);
    }
    for (let i = 0; i < 300; i++) {
      const r = (i * 37) % 256;
      const g = (i * 91) % 256;
      const b = (i * 53) % 256;
      const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
      expect(channelDiff(oklchToHex(hexToOklch(hex)), hex)).toBeLessThanOrEqual(1);
    }
  });

  it('round-trips the 1press violet exactly', () => {
    expect(oklchToHex(hexToOklch('#5b45e0'))).toBe('#5b45e0');
  });

  it('gamut maps by lowering chroma only', () => {
    const wild = { l: 0.7, c: 0.4, h: 150 };
    expect(isInSrgbGamut(wild)).toBe(false);
    const mapped = gamutMap(wild);
    expect(isInSrgbGamut(mapped)).toBe(true);
    expect(mapped.l).toBe(0.7);
    expect(mapped.h).toBe(150);
    expect(mapped.c).toBeLessThan(0.4);
    expect(mapped.c).toBeGreaterThan(0.1);
    const back = hexToOklch(oklchToHex(wild));
    expect(back.l).toBeCloseTo(0.7, 2);
  });

  it('throws on unparseable input', () => {
    expect(() => hexToOklch('nope')).toThrow();
  });
});
