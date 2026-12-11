import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { RULE_WEIGHTS } from '../src/press/score';
import { CODE_ONLY_RULES, scoreSample, TASTE_RULES, tasteRule } from '../src/rules';
import type { PageSample, StyleSample } from '../src/sample';

const STANDARD = [
  'One primary action per screen; clear hierarchy through size and contrast.',
  'Restraint: about 4 type sizes, 2 weights, 1 accent, a 4px spacing grid.',
  'Real content: no hype copy, decorative gradients or emoji icons.',
  'Accessible: 4.5:1 text contrast, 44px targets, visible focus.',
];
const LESSONS = path.resolve(__dirname, '../../tools/content/lessons');

function el(p: Partial<StyleSample>): StyleSample {
  return {
    tag: 'p',
    text: 'Plain text',
    box: { x: 0, y: 0, w: 300, h: 24 },
    fontFamily: 'Fraunces, serif',
    fontSize: 16,
    fontWeight: 400,
    lineHeight: 24,
    letterSpacing: null,
    textTransform: 'none',
    color: '#1c1b3a',
    backgroundColor: 'rgba(0, 0, 0, 0)',
    effectiveBackground: '#ffffff',
    backgroundImage: 'none',
    borderRadius: 0,
    boxShadow: 'none',
    margin: [0, 0, 0, 0],
    padding: [0, 0, 0, 0],
    gap: null,
    interactive: false,
    role: null,
    effects: '',
    ...p,
  };
}
const page = (elements: StyleSample[], extra: Partial<PageSample> = {}): PageSample => ({
  url: 'https://example.com',
  title: 'Example',
  viewport: { width: 1440, height: 900 },
  theme: 'light',
  elements,
  headings: elements
    .filter((e) => /^h[1-6]$/.test(e.tag))
    .map((e) => ({ level: Number(e.tag[1]), text: e.text })),
  text: elements.map((e) => e.text).join(' '),
  focusVisible: true,
  rootVars: {},
  ...extra,
});

describe('taste rule registry', () => {
  it('documents every engine rule with a standard line and a real lesson', () => {
    for (const key of Object.keys(RULE_WEIGHTS)) expect(tasteRule(key), key).toBeDefined();
    for (const r of [...TASTE_RULES, ...CODE_ONLY_RULES]) {
      expect(r.id).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(r.standard.length, r.id).toBeGreaterThan(10);
      expect(existsSync(path.join(LESSONS, `${r.learn}.md`)), `${r.id} -> /learn/${r.learn}`).toBe(
        true,
      );
    }
    for (const r of TASTE_RULES) expect(STANDARD, r.id).toContain(r.standard);
  });

  it('has unique ids', () => {
    const ids = [...TASTE_RULES, ...CODE_ONLY_RULES].map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('scoreSample', () => {
  it('passes a restrained page', () => {
    const r = scoreSample(
      page([
        el({
          tag: 'h1',
          text: 'Plan your week',
          fontSize: 40,
          fontWeight: 500,
          box: { x: 80, y: 80, w: 600, h: 48 },
        }),
        el({
          text: 'Tasks, notes and a calendar in one quiet place.',
          box: { x: 80, y: 150, w: 600, h: 24 },
        }),
        el({
          tag: 'button',
          text: 'Start',
          interactive: true,
          role: 'button',
          color: '#ffffff',
          backgroundColor: '#5b45e0',
          effectiveBackground: '#5b45e0',
          box: { x: 80, y: 200, w: 120, h: 44 },
          padding: [12, 24, 12, 24],
        }),
      ]),
    );
    expect(r.score).toBeGreaterThanOrEqual(80);
    expect(r.marks.filter((m) => m.severity === 'high')).toEqual([]);
  });

  it('fails a loud page with canonical ids and real lesson links', () => {
    const els = Array.from({ length: 12 }, (_, i) =>
      el({
        tag: i === 0 ? 'h1' : 'p',
        text: i % 2 ? 'Revolutionary, seamless, next-level 🚀' : 'Unlock the power of AI',
        fontSize: 11 + i * 3,
        fontFamily: ['Inter', 'Poppins', 'Lato', 'Oswald'][i % 4] + ', sans-serif',
        fontWeight: [300, 400, 600, 800][i % 4]!,
        color: i % 3 ? '#c8c8c8' : ['#e11d48', '#0ea5e9', '#84cc16', '#f59e0b'][i % 4]!,
        box: { x: 40 + i * 13, y: i * 40, w: 500, h: 30 },
      }),
    );
    const r = scoreSample(page(els, { focusVisible: false }));
    expect(r.score).toBeLessThan(60);
    const ids = r.marks.map((m) => m.rule);
    expect(ids).toEqual(
      expect.arrayContaining(['contrast', 'type-scale', 'typefaces', 'hype-copy', 'focus']),
    );
    for (const m of r.marks) {
      const rule = tasteRule(m.rule);
      expect(rule?.id, m.rule).toBe(m.rule);
      expect(m.learn).toBe(rule!.learn);
    }
    for (const k of Object.keys(r.rules)) expect(tasteRule(k)?.id).toBe(k);
  });
});
