import { describe, expect, it } from 'vitest';
import {
  BUILTIN_TASTES,
  getBuiltinTaste,
  masterPrompt,
  systemToTaste,
  validateTaste,
} from '../../src/press/tastes';
import { cosine, sampleToFeatures, surpriseMe, tokensToFeatures } from '../../src/press/surprise';
import { pressPrompt } from '../../src/press/prompt';
import type { PageSample, StyleSample } from '../../src/sample';

describe('built-in tastes', () => {
  it('ships Linear, Stripe, Things and Arc', () => {
    expect(BUILTIN_TASTES.map((t) => t.id)).toEqual(['linear', 'stripe', 'things', 'arc']);
  });

  it.each(BUILTIN_TASTES.map((t) => [t.id, t] as const))(
    '%s has complete, accessible tokens and a master prompt',
    (_id, t) => {
      expect(validateTaste(t)).toEqual([]);
      expect(t.masterPrompt.length).toBeGreaterThan(400);
      expect(t.label).toMatch(/-inspired$/);
      expect(t.credit).toMatch(/not affiliated/);
    },
  );

  it('master prompts use plain words, no hype or emoji', () => {
    for (const t of BUILTIN_TASTES) {
      expect(t.masterPrompt).not.toMatch(
        /revolutionary|stunning|world-class|seamless|\p{Extended_Pictographic}/iu,
      );
    }
  });

  it('master prompt names both schemes and the type scale', () => {
    const t = getBuiltinTaste('linear')!;
    const p = masterPrompt(t);
    expect(p).toContain(t.tokens.color.dark.accent);
    expect(p).toContain(t.tokens.color.light.canvas);
    expect(p).toContain(t.tokens.type.scale.join(', '));
  });
});

describe('systemToTaste', () => {
  it('turns a sparse system into a complete taste with a fallback for bad values', () => {
    const t = systemToTaste({
      slug: 'acme',
      name: 'Acme',
      tokens: { color: { accent: '#0f766e', ink: 'not-a-color' }, radius: { control: 12 } },
    });
    expect(t.id).toBe('system:acme');
    expect(t.kind).toBe('system');
    expect(t.tokens.color.light.accent).toBe('#0f766e');
    expect(t.tokens.color.light.ink).toBe(getBuiltinTaste('stripe')!.tokens.color.light.ink);
    expect(t.tokens.radius.control).toBe(12);
    expect(t.masterPrompt).toContain('#0f766e');
  });
});

function el(p: Partial<StyleSample>): StyleSample {
  return {
    tag: 'div',
    text: '',
    box: { x: 0, y: 0, w: 100, h: 20 },
    fontFamily: 'Inter, sans-serif',
    fontSize: 16,
    fontWeight: 400,
    lineHeight: null,
    letterSpacing: null,
    textTransform: 'none',
    color: '#111111',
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

function page(elements: StyleSample[], theme: 'light' | 'dark' = 'light'): PageSample {
  return {
    url: 'https://x.dev',
    title: 'X',
    viewport: { width: 1440, height: 900 },
    theme,
    elements,
    headings: [],
    text: '',
    focusVisible: true,
    rootVars: {},
  };
}

describe('surprise me', () => {
  it('each taste is closest to itself', () => {
    for (const t of BUILTIN_TASTES) {
      expect(surpriseMe(tokensToFeatures(t.tokens), BUILTIN_TASTES).id).toBe(t.id);
    }
  });

  it('a dark, compact page with a violet button picks Linear', () => {
    const s = page(
      [
        el({ tag: 'body', backgroundColor: '#101012', box: { x: 0, y: 0, w: 1440, h: 3000 } }),
        el({
          tag: 'a',
          text: 'Start',
          interactive: true,
          backgroundColor: '#6b66e6',
          color: '#fff',
          borderRadius: 6,
        }),
        el({ tag: 'p', text: 'x', fontSize: 13 }),
      ],
      'dark',
    );
    expect(surpriseMe(sampleToFeatures(s), BUILTIN_TASTES).id).toBe('linear');
  });

  it('a warm page with a red pill button and serif headlines picks Arc', () => {
    const s = page([
      el({ tag: 'body', backgroundColor: '#fff6f0', box: { x: 0, y: 0, w: 1440, h: 3000 } }),
      el({ tag: 'h1', text: 'Hello', fontFamily: 'Georgia, serif' }),
      el({
        tag: 'button',
        text: 'Go',
        interactive: true,
        backgroundColor: '#e03a52',
        color: '#fff',
        borderRadius: 16,
      }),
    ]);
    expect(surpriseMe(sampleToFeatures(s), BUILTIN_TASTES).id).toBe('arc');
  });

  it('respects exclusions and is deterministic', () => {
    const f = tokensToFeatures(getBuiltinTaste('linear')!.tokens);
    expect(surpriseMe(f, BUILTIN_TASTES, ['linear']).id).not.toBe('linear');
    expect(surpriseMe(f, BUILTIN_TASTES, ['linear']).id).toBe(
      surpriseMe(f, BUILTIN_TASTES, ['linear']).id,
    );
    expect(() => surpriseMe(f, [], [])).toThrow();
  });

  it('cosine handles zero vectors', () => {
    expect(cosine([0, 0], [1, 0])).toBe(0);
    expect(cosine([1, 0], [1, 0])).toBeCloseTo(1);
  });
});

describe('pressPrompt', () => {
  it('lists up to five fixes and the taste rules', () => {
    const taste = getBuiltinTaste('things')!;
    const marks = Array.from({ length: 7 }, (_, i) => ({
      rule: `r${i}`,
      severity: 'high' as const,
      title: `Mark ${i}`,
      detail: '',
      fix: `Fix ${i}.`,
      learn: 'foundations/hierarchy',
    }));
    const p = pressPrompt({ taste, url: 'https://acme.dev', marks });
    expect(p).toContain('https://acme.dev');
    expect(p).toContain('5. Mark 4. Fix 4.');
    expect(p).not.toContain('Mark 5');
    expect(p).toContain(taste.tokens.color.light.accent);
    expect(p).not.toMatch(/\n\n\n/);
  });
});

describe('systemToTaste with community token shapes', () => {
  it('reads a named-step type scale and survives junk fonts (crashed /press before)', () => {
    const t = systemToTaste({
      slug: 'paper-type',
      name: 'Paper Type',
      tokens: {
        type: {
          scale: {
            small: { size: 14, weight: 400 },
            body: { size: 17, weight: 400, lineHeight: 1.65 },
            h2: { size: 28 },
            h1: { size: 44 },
          },
          head: 'Fraunces',
          leading: 'tight',
        } as never,
      },
    });
    expect(t.tokens.type.scale).toEqual([14, 17, 28, 44]);
    expect(typeof t.tokens.type.head.family).toBe('string');
    expect(t.tokens.type.leading.body).toBeGreaterThan(1);
    expect(() => masterPrompt(t)).not.toThrow();
  });

  it('falls back to the base scale when too few sizes are given', () => {
    const t = systemToTaste({ slug: 'x', name: 'X', tokens: { type: { scale: [16] } } });
    expect(t.tokens.type.scale.length).toBeGreaterThanOrEqual(4);
  });
});
