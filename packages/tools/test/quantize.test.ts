import { describe, expect, it } from 'vitest';
import { contrastRatio } from '@1press/taste/color';
import { extractSwatches, guessRoles, screenshotPrompt, screenshotToTokens } from '../src/quantize';
import { themeIssues } from '../src/palette';

type RGBA = [number, number, number, number];

/** An image of horizontal bands: each band has a color and a height in rows. */
function bands(
  width: number,
  parts: { color: RGBA; rows: number }[],
): { data: Uint8ClampedArray; width: number; height: number } {
  const height = parts.reduce((n, p) => n + p.rows, 0);
  const data = new Uint8ClampedArray(width * height * 4);
  let y = 0;
  for (const p of parts) {
    for (let r = 0; r < p.rows; r++, y++) {
      for (let x = 0; x < width; x++) data.set(p.color, (y * width + x) * 4);
    }
  }
  return { data, width, height };
}

describe('extractSwatches', () => {
  it('finds three solid blocks with the right shares', () => {
    const img = bands(300, [
      { color: [255, 255, 255, 255], rows: 150 },
      { color: [28, 27, 58, 255], rows: 100 },
      { color: [91, 69, 224, 255], rows: 50 },
    ]);
    const sw = extractSwatches(img.data, img.width, img.height);
    expect(sw.map((s) => s.hex)).toEqual(['#ffffff', '#1c1b3a', '#5b45e0']);
    expect(sw[0]?.share).toBeCloseTo(0.5, 1);
    expect(Math.abs((sw[0]?.share ?? 0) - 0.5)).toBeLessThan(0.02);
    expect(Math.abs((sw[1]?.share ?? 0) - 1 / 3)).toBeLessThan(0.02);
    expect(Math.abs((sw[2]?.share ?? 0) - 1 / 6)).toBeLessThan(0.02);
  });

  it('handles a two-color checker', () => {
    const w = 64;
    const h = 64;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const on = (Math.floor(x / 8) + Math.floor(y / 8)) % 2 === 0;
        data.set(on ? [225, 29, 72, 255] : [14, 165, 233, 255], (y * w + x) * 4);
      }
    }
    const sw = extractSwatches(data, w, h);
    expect(sw).toHaveLength(2);
    expect(sw.map((s) => s.hex).sort()).toEqual(['#0ea5e9', '#e11d48']);
    for (const s of sw) expect(Math.abs(s.share - 0.5)).toBeLessThan(0.02);
  });

  it('returns no swatches for a fully transparent image', () => {
    const data = new Uint8ClampedArray(50 * 50 * 4);
    expect(extractSwatches(data, 50, 50)).toEqual([]);
    expect(extractSwatches(new Uint8ClampedArray(0), 0, 0)).toEqual([]);
    const result = screenshotToTokens(data, 50, 50);
    expect(result.swatches).toEqual([]);
    expect(result.roles.canvas).toBeNull();
    expect(screenshotPrompt(result)).toMatch(/No opaque pixels/);
  });

  it('skips transparent pixels when computing shares', () => {
    const img = bands(100, [
      { color: [0, 0, 0, 0], rows: 50 },
      { color: [255, 0, 0, 255], rows: 50 },
    ]);
    const sw = extractSwatches(img.data, img.width, img.height);
    expect(sw).toHaveLength(1);
    expect(sw[0]?.hex).toBe('#ff0000');
    expect(sw[0]?.share).toBe(1);
  });

  it('downsamples large images and caps the swatch count', () => {
    const w = 1000;
    const h = 1000;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++)
      data.set([(i * 7) % 256, (i * 13) % 256, (i * 29) % 256, 255], i * 4);
    const sw = extractSwatches(data, w, h, { maxColors: 6 });
    expect(sw.length).toBeLessThanOrEqual(6);
    expect(sw.reduce((n, s) => n + s.share, 0)).toBeCloseTo(1, 6);
    expect(sw.reduce((n, s) => n + s.count, 0)).toBeLessThanOrEqual(10000);
  });
});

describe('guessRoles and screenshotToTokens', () => {
  const page = bands(200, [
    { color: [255, 255, 255, 255], rows: 70 },
    { color: [28, 27, 58, 255], rows: 20 },
    { color: [91, 69, 224, 255], rows: 10 },
  ]);

  it('reads canvas, ink and accent from a synthetic page', () => {
    const roles = guessRoles(extractSwatches(page.data, page.width, page.height));
    expect(roles.canvas).toBe('#ffffff');
    expect(roles.ink).toBe('#1c1b3a');
    expect(roles.accent).toBe('#5b45e0');
  });

  it('finds muted and line on a richer page', () => {
    const img = bands(200, [
      { color: [255, 255, 255, 255], rows: 60 },
      { color: [17, 17, 17, 255], rows: 15 },
      { color: [107, 107, 107, 255], rows: 10 },
      { color: [229, 229, 229, 255], rows: 10 },
      { color: [225, 29, 72, 255], rows: 5 },
    ]);
    const roles = guessRoles(extractSwatches(img.data, img.width, img.height));
    expect(roles).toEqual({
      canvas: '#ffffff',
      ink: '#111111',
      accent: '#e11d48',
      muted: '#6b6b6b',
      line: '#e5e5e5',
    });
  });

  it('builds tokens seeded with the detected colors, still passing contrast', () => {
    const result = screenshotToTokens(page.data, page.width, page.height);
    const c = result.tokens.color;
    if (!c) throw new Error('no color');
    expect(c.brand).toBe('#5b45e0');
    expect(c.light.canvas).toBe('#ffffff');
    expect(c.light.ink).toBe('#1c1b3a');
    expect(themeIssues(c.light)).toEqual([]);
    expect(themeIssues(c.dark)).toEqual([]);
    const p = screenshotPrompt(result);
    expect(p).toContain('#5b45e0');
    expect(p).toContain('70%');
  });

  it('seeds the dark theme from a dark screenshot', () => {
    const img = bands(100, [
      { color: [20, 19, 42, 255], rows: 80 },
      { color: [238, 237, 249, 255], rows: 15 },
      { color: [143, 125, 255, 255], rows: 5 },
    ]);
    const result = screenshotToTokens(img.data, img.width, img.height);
    expect(result.roles.canvas).toBe('#14132a');
    expect(result.roles.ink).toBe('#eeedf9');
    const c = result.tokens.color;
    if (!c) throw new Error('no color');
    expect(c.dark.canvas).toBe('#14132a');
    expect(contrastRatio(c.dark.ink, c.dark.canvas)).toBeGreaterThanOrEqual(7);
    expect(themeIssues(c.dark)).toEqual([]);
  });
});
