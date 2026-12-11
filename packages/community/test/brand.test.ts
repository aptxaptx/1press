import { describe, expect, it } from 'vitest';
import { validateBrief, type Brief } from '../src/brand/brief';
import { generateBrand } from '../src/brand/generate';
import { buildLogos } from '../src/brand/logo';
import {
  buildPalette,
  contrastRatio,
  ensureContrast,
  hexToOklch,
  hueDelta,
  oklchToHex,
  RAMP_STEPS,
  seedColorFor,
} from '../src/brand/palette';
import { buildType, FONT_PAIRINGS } from '../src/brand/type';
import { buildVoice, hasHype } from '../src/brand/voice';
import { validateSystem } from '../src/systems';

const HEX = /^#[0-9a-f]{6}$/;

/** Minimal XML well-formedness check: properly nested tags, no stray < or & in text. */
function wellFormed(xml: string): boolean {
  const stack: string[] = [];
  const tag = /<(\/?)([a-zA-Z][\w:-]*)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>/g;
  let last = 0;
  for (const m of xml.matchAll(tag)) {
    const between = xml.slice(last, m.index);
    if (/[<>]|&(?!(?:amp|lt|gt|quot|apos|#\d+);)/.test(between)) return false;
    last = (m.index ?? 0) + m[0].length;
    const [, close, name, , self] = m;
    if (self) continue;
    if (close) {
      if (stack.pop() !== name) return false;
    } else stack.push(name ?? '');
  }
  return stack.length === 0 && last === xml.length;
}

const brief: Brief = {
  name: 'Tally',
  whatItDoes: 'Tracks shared expenses for small teams',
  audience: 'founders and small finance teams',
  feel: ['calm', 'precise', 'friendly'],
  avoid: ['Expensify'],
};

const briefs: Brief[] = [
  brief,
  { ...brief, name: 'Kiln', feel: ['bold', 'playful', 'warm'] },
  { ...brief, name: 'Moss', feel: ['natural', 'gentle', 'honest'] },
  { ...brief, name: 'Vault', feel: ['serious', 'trustworthy', 'minimal'] },
  { ...brief, name: 'Lumen', feel: ['elegant', 'luxury', 'quiet'] },
  { ...brief, name: 'Zap', feel: ['xyz', 'abc', 'qrs'] },
  { ...brief, name: 'Yellow Co', feel: ['calm', 'clean', 'simple'], color: '#ffd400' },
  { ...brief, name: 'Grey', feel: ['calm', 'clean', 'simple'], color: '#808080' },
];

describe('brief validation', () => {
  it('accepts a good brief and normalizes it', () => {
    const r = validateBrief({
      name: '  Tally ',
      whatItDoes: 'Tracks shared expenses',
      audience: 'founders',
      feel: 'Calm, precise friendly',
      avoid: 'Expensify, Ramp',
      color: '#5B45E0',
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.brief.name).toBe('Tally');
      expect(r.brief.feel).toEqual(['calm', 'precise', 'friendly']);
      expect(r.brief.avoid).toEqual(['Expensify', 'Ramp']);
      expect(r.brief.color).toBe('#5b45e0');
    }
  });
  it('rejects missing fields, wrong feel count and bad colors', () => {
    const r = validateBrief({ name: '', feel: ['calm'], color: 'blue' });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors).toContain('Add a product name.');
      expect(r.errors).toContain('Pick exactly three words for the feel.');
      expect(r.errors).toContain('Use a hex color like #5b45e0.');
    }
  });
});

describe('color math', () => {
  it('round-trips hex through OKLCH', () => {
    for (const hex of ['#5b45e0', '#1c1b3a', '#f3f2fa', '#1f8a5b', '#ffffff', '#000000']) {
      expect(oklchToHex(hexToOklch(hex))).toBe(hex);
    }
  });
  it('matches known OKLCH values', () => {
    const white = hexToOklch('#ffffff');
    expect(white.l).toBeCloseTo(1, 3);
    expect(white.c).toBeLessThan(1e-3);
    const red = hexToOklch('#ff0000');
    expect(red.l).toBeCloseTo(0.628, 2);
    expect(red.c).toBeCloseTo(0.258, 2);
    expect(red.h).toBeCloseTo(29.2, 0);
  });
  it('computes WCAG contrast', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#5b45e0', '#ffffff')).toBeGreaterThan(4.5);
  });
  it('ensureContrast fixes failing pairs', () => {
    const fixed = ensureContrast('#bbbbff', ['#ffffff']);
    expect(contrastRatio(fixed, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    const light = ensureContrast('#333366', ['#111122']);
    expect(contrastRatio(light, '#111122')).toBeGreaterThanOrEqual(4.5);
  });
});

describe('palette', () => {
  it('builds valid, monotonic ramps and passing text pairs for many seeds', () => {
    for (const b of briefs) {
      const p = buildPalette(seedColorFor(b));
      for (const ramp of [p.brand.light, p.neutral.light]) {
        const ls = RAMP_STEPS.map((s) => hexToOklch(ramp[s]).l);
        RAMP_STEPS.forEach((s) => expect(ramp[s]).toMatch(HEX));
        for (let i = 1; i < ls.length; i++) expect(ls[i]!).toBeLessThan(ls[i - 1]!);
      }
      for (const ramp of [p.brand.dark, p.neutral.dark]) {
        const ls = RAMP_STEPS.map((s) => hexToOklch(ramp[s]).l);
        RAMP_STEPS.forEach((s) => expect(ramp[s]).toMatch(HEX));
        for (let i = 1; i < ls.length; i++) expect(ls[i]!).toBeGreaterThan(ls[i - 1]!);
      }
      for (const mode of ['light', 'dark'] as const) {
        Object.values(p.roles[mode]).forEach((c) => expect(c).toMatch(HEX));
      }
      expect(p.checks.length).toBeGreaterThan(20);
      for (const check of p.checks) {
        expect(
          check.ratio,
          `${b.name} ${check.mode} ${check.fg}/${check.bg}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
  it('tints neutrals with the brand hue', () => {
    const p = buildPalette('#5b45e0');
    const n = hexToOklch(p.neutral.light[500]);
    expect(Math.abs(hueDelta(n.h, p.hue))).toBeLessThan(15);
    expect(n.c).toBeLessThan(0.03);
  });
  it('maps feel words to hues', () => {
    const calm = hexToOklch(seedColorFor({ name: 'A', feel: ['calm', 'serene', 'gentle'] }));
    const bold = hexToOklch(seedColorFor({ name: 'A', feel: ['bold', 'energetic', 'confident'] }));
    expect(Math.abs(hueDelta(calm.h, 205))).toBeLessThan(25);
    expect(Math.abs(hueDelta(bold.h, 32))).toBeLessThan(25);
    expect(bold.c).toBeGreaterThan(calm.c);
  });
  it('uses the given color and is biased by pick colors', () => {
    expect(seedColorFor({ name: 'A', feel: [], color: '#5b45e0' })).toBe('#5b45e0');
    const plain = hexToOklch(seedColorFor({ name: 'A', feel: ['calm', 'serene', 'gentle'] }));
    const biased = hexToOklch(
      seedColorFor(
        { name: 'A', feel: ['calm', 'serene', 'gentle'] },
        { pickColors: ['#e0452b', '#ff5a1f'] },
      ),
    );
    expect(Math.abs(hueDelta(biased.h, 35))).toBeLessThan(Math.abs(hueDelta(plain.h, 35)));
  });
});

describe('type', () => {
  it('keeps every size on the 4px grid, rising, with 6 steps', () => {
    for (const b of briefs) {
      const t = buildType(b);
      expect(t.scale).toHaveLength(6);
      let prev = 0;
      for (const s of t.scale) {
        expect(s.size % 4).toBe(0);
        expect(s.size).toBeGreaterThan(prev);
        prev = s.size;
        expect(s.lineHeight).toBeGreaterThanOrEqual(1.1);
        expect(s.lineHeight).toBeLessThanOrEqual(1.6);
      }
      expect(t.scale.find((s) => s.name === 'body')?.size).toBe(16);
      const weights = new Set(t.scale.map((s) => s.weight));
      expect(weights.size).toBeLessThanOrEqual(2);
    }
  });
  it('picks pairings that match the feel', () => {
    expect(
      buildType({ name: 'X', feel: ['technical', 'precise', 'serious'] }).pairing.tags,
    ).toContain('technical');
    expect(buildType({ name: 'X', feel: ['playful', 'fun', 'friendly'] }).pairing.tags).toContain(
      'playful',
    );
    expect(FONT_PAIRINGS.length).toBeGreaterThanOrEqual(10);
  });
});

describe('logos', () => {
  it('returns 3 to 4 safe, monochrome SVG concepts', () => {
    for (const name of ['Tally', 'a<b>&"c\'', '東京 Studio', '42']) {
      const logos = buildLogos(name, { fontFamily: 'Fraunces' });
      expect(logos.length).toBeGreaterThanOrEqual(3);
      expect(logos.length).toBeLessThanOrEqual(4);
      for (const l of logos) {
        expect(l.svg).toMatch(
          /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 \d+ \d+"/,
        );
        expect(l.svg).toMatch(/<title>[^<]+<\/title>/);
        expect(l.svg.endsWith('</svg>')).toBe(true);
        expect(l.svg).not.toMatch(/<script|javascript:|href=|xlink|@import|url\((?!#)/i);
        expect(l.svg).not.toMatch(/<b>/);
        expect(l.svg).toContain('currentColor');
        expect(wellFormed(l.svg)).toBe(true);
      }
    }
  });
  it('is deterministic per name and variant', () => {
    expect(buildLogos('Tally')).toEqual(buildLogos('Tally'));
    expect(buildLogos('Tally', { variant: 1 })).not.toEqual(buildLogos('Tally'));
  });
});

describe('voice', () => {
  it('writes principles, word lists and plain sample lines', () => {
    const v = buildVoice(brief);
    expect(v.principles.length).toBeGreaterThanOrEqual(3);
    expect(v.do.length).toBeGreaterThan(0);
    expect(v.dont).toContain('seamless');
    expect(v.samples.length).toBe(6);
    for (const s of v.samples) {
      expect(hasHype(s.line)).toBe(false);
      expect(s.line).not.toContain('!');
    }
  });
  it('strips emoji from the brief', () => {
    const v = buildVoice({ ...brief, whatItDoes: 'Tracks expenses 🚀' });
    v.samples.forEach((s) => expect(hasHype(s.line)).toBe(false));
  });
  it('detects hype words', () => {
    expect(hasHype('A seamless way to pay')).toBe(true);
    expect(hasHype('Pay your team')).toBe(false);
  });
});

describe('generateBrand', () => {
  it('produces a system that passes the shared validator', () => {
    for (const b of briefs) {
      const brand = generateBrand(b, { colors: ['#e0452b'] });
      const r = validateSystem(brand.system);
      expect(r.errors).toEqual([]);
      expect(brand.system.components.map((c) => c.name)).toEqual([
        'Button',
        'Input',
        'Card',
        'Nav',
        'Modal',
        'Table',
        'Toast',
        'Tabs',
      ]);
      expect(brand.system.prompt).toContain(b.name);
      Object.values(brand.system.tokens.spacing.scale).forEach((v) => expect(v % 4).toBe(0));
    }
  });
  it('is deterministic', () => {
    expect(generateBrand(brief, { ids: ['p1'], colors: ['#ff0000'] })).toEqual(
      generateBrand(brief, { ids: ['p1'], colors: ['#ff0000'] }),
    );
  });
  it('runs well under one second', () => {
    const start = performance.now();
    for (const b of briefs) generateBrand(b);
    const perBrand = (performance.now() - start) / briefs.length;
    expect(perBrand).toBeLessThan(250);
  });
});
