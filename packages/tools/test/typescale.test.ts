import { describe, expect, it } from 'vitest';
import {
  FONT_PAIRS,
  RATIOS,
  generateTypeScale,
  lineHeightFor,
  typeAdvice,
  typePrompt,
} from '../src/typescale';

describe('generateTypeScale', () => {
  it('builds a major-third scale from 16px', () => {
    const t = generateTypeScale({ base: 16, ratio: 1.25 });
    expect(t.steps.map((s) => s.size)).toEqual([13, 16, 20, 25, 31, 39]);
    expect(t.steps.map((s) => s.name)).toEqual([
      'text-1',
      'text-2',
      'text-3',
      'text-4',
      'text-5',
      'text-6',
    ]);
    expect(t.steps.map((s) => s.use)).toEqual(['caption', 'body', 'lead', 'h3', 'h2', 'h1']);
    expect(t.headFamily).toBe('-apple-system');
    expect(t.bodyFamily).toBe('-apple-system');
  });

  it('accepts a ratio id, a pair id and explicit families', () => {
    expect(generateTypeScale({ ratio: 'perfect-fourth' }).ratio).toBe(1.333);
    expect(generateTypeScale({ pair: 'ibm-plex' }).monoFamily).toBe('IBM Plex Mono');
    const t = generateTypeScale({ families: { head: 'Geist', body: 'Geist', headWeight: 600 } });
    expect(t.headFamily).toBe('Geist');
    expect(t.headWeight).toBe(600);
    expect(() => generateTypeScale({ ratio: 'nope' as never })).toThrow();
  });

  it('rounds to roundTo and clamps steps', () => {
    const t = generateTypeScale({ roundTo: 4, steps: 20 });
    expect(t.steps).toHaveLength(10);
    for (const s of t.steps) expect(s.size % 4).toBe(0);
  });

  it('keeps body line heights at 1.5 to 1.6 and headlines near 1.1 to 1.2', () => {
    for (const r of RATIOS) {
      for (const s of generateTypeScale({ ratio: r.value, steps: 8 }).steps) {
        if (s.size <= 20) {
          expect(s.lineHeight).toBeGreaterThanOrEqual(1.5);
          expect(s.lineHeight).toBeLessThanOrEqual(1.6);
        }
        if (s.size >= 40) {
          expect(s.lineHeight).toBeGreaterThanOrEqual(1.02);
          expect(s.lineHeight).toBeLessThanOrEqual(1.23);
        }
      }
    }
  });

  it('lands line boxes on the 4px grid where the band allows', () => {
    for (const size of [13, 16, 20, 25, 31, 39, 48, 56]) {
      expect(Math.round(size * lineHeightFor(size)) % 4).toBe(0);
    }
  });
});

describe('typeAdvice', () => {
  it('is quiet for a good scale', () => {
    expect(typeAdvice(generateTypeScale())).toEqual([]);
  });
  it('flags too many steps, flat and jumpy ratios, small body', () => {
    expect(typeAdvice(generateTypeScale({ steps: 8 })).join(' ')).toMatch(/8 sizes/);
    expect(typeAdvice(generateTypeScale({ ratio: 1.067 })).join(' ')).toMatch(/too flat/);
    expect(typeAdvice(generateTypeScale({ ratio: 1.618 })).join(' ')).toMatch(/too jumpy/);
    expect(typeAdvice(generateTypeScale({ base: 12 })).join(' ')).toMatch(/hard to read/);
  });
  it('flags a third weight in a single-family system', () => {
    const t = generateTypeScale({
      families: { head: 'Manrope', body: 'Manrope', headWeight: 800 },
    });
    expect(typeAdvice(t).join(' ')).toMatch(/third weight/);
  });
});

describe('FONT_PAIRS and typePrompt', () => {
  it('has unique ids and about 10 pairs', () => {
    expect(new Set(FONT_PAIRS.map((p) => p.id)).size).toBe(FONT_PAIRS.length);
    expect(FONT_PAIRS.length).toBeGreaterThanOrEqual(8);
  });
  it('names families and every step', () => {
    const p = typePrompt(generateTypeScale());
    expect(p).toContain('-apple-system');
    expect(p).toContain('--text-6: 39px');
    expect(p).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
  });
});
