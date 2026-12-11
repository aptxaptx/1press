import { describe, expect, it } from 'vitest';
import {
  RULES,
  ROAST_BANNED,
  ROAST_HEADLINES,
  ROAST_TEMPLATES,
  isAboutDesign,
  roast,
  scoreCode,
} from '../src/check';
import { AI_LANDING, RESTRAINED_CSS } from './check-fixtures';

describe('roast templates', () => {
  it('cover every rule with 2 or 3 variants', () => {
    for (const r of RULES) {
      const t = ROAST_TEMPLATES[r.id];
      expect(t, r.id).toBeDefined();
      expect(t?.length).toBeGreaterThanOrEqual(2);
      expect(t?.length).toBeLessThanOrEqual(3);
    }
  });
  it('every template and headline is about the design', () => {
    const all = [
      ...Object.values(ROAST_TEMPLATES).flat(),
      ...ROAST_HEADLINES.flatMap((b) => b.headlines),
    ];
    for (const line of all) {
      expect(isAboutDesign(line), line).toBe(true);
      expect(line).not.toMatch(/\p{Extended_Pictographic}/u);
    }
  });
});

describe('isAboutDesign', () => {
  it('rejects banned words and second-person attacks', () => {
    for (const w of ROAST_BANNED) expect(isAboutDesign(`This page is ${w}.`), w).toBe(false);
    expect(isAboutDesign('You are bad at this.')).toBe(false);
    expect(isAboutDesign("You're clearly new to CSS.")).toBe(false);
    expect(isAboutDesign('Your taste needs work.')).toBe(false);
    expect(isAboutDesign('The designer gave up here.')).toBe(false);
    expect(isAboutDesign('')).toBe(false);
  });
  it('accepts lines about the design', () => {
    expect(isAboutDesign('The palette has too many accents.')).toBe(true);
    expect(isAboutDesign('These buttons are bold and clear.')).toBe(true);
  });
});

describe('roast', () => {
  const bad = scoreCode(AI_LANDING, 'Landing.tsx');
  it('is deterministic for a seed', () => {
    expect(roast(bad, 7)).toEqual(roast(bad, 7));
  });
  it('varies with the seed', () => {
    const outs = new Set([0, 1, 2, 3, 4].map((s) => JSON.stringify(roast(bad, s).lines)));
    expect(outs.size).toBeGreaterThan(1);
  });
  it('writes one line per top mark, at most 6, all about the design', () => {
    const r = roast(bad, 3);
    expect(r.lines.length).toBeGreaterThan(0);
    expect(r.lines.length).toBeLessThanOrEqual(6);
    expect(r.fixes.length).toBe(r.lines.length);
    for (const l of [r.headline, ...r.lines]) expect(isAboutDesign(l), l).toBe(true);
  });
  it('bands the headline by score', () => {
    const good = scoreCode(RESTRAINED_CSS, 'a.css');
    const hi = ROAST_HEADLINES.find((b) => b.min === 90)?.headlines ?? [];
    const lo = ROAST_HEADLINES.find((b) => b.min === 0)?.headlines ?? [];
    if (good.score >= 90) expect(hi).toContain(roast(good).headline);
    expect(roast({ score: 95, marks: [], rules: {} }).headline).toMatch(/roast/i);
    expect(lo).toContain(roast({ score: 10, marks: [], rules: {} }, 1).headline);
  });
  it('handles a clean result', () => {
    const r = roast({ score: 100, marks: [], rules: {} });
    expect(r.lines).toHaveLength(1);
  });
});
