import { describe, expect, it } from 'vitest';
import type { PageSample, StyleSample } from '@1press/taste';
import { scoreSample } from '@1press/taste';
import { interimScore, scorePage } from '../src/score';

function el(over: Partial<StyleSample>): StyleSample {
  return {
    tag: 'p',
    text: 'Plain text',
    box: { x: 0, y: 0, w: 200, h: 24 },
    fontFamily: 'Inter',
    fontSize: 16,
    fontWeight: 400,
    lineHeight: 24,
    letterSpacing: null,
    textTransform: 'none',
    color: 'rgb(20, 20, 20)',
    backgroundColor: 'rgba(0, 0, 0, 0)',
    effectiveBackground: 'rgb(255, 255, 255)',
    backgroundImage: 'none',
    borderRadius: 0,
    boxShadow: 'none',
    margin: [0, 0, 0, 0],
    padding: [0, 0, 0, 0],
    gap: null,
    interactive: false,
    role: null,
    effects: '',
    ...over,
  };
}
function page(elements: StyleSample[], text = 'Plan your work', width = 1440): PageSample {
  return {
    url: 'https://x.test',
    title: 'x',
    viewport: { width, height: 900 },
    theme: 'light',
    elements,
    headings: [],
    text,
    focusVisible: null,
    rootVars: {},
  };
}

describe('interim score', () => {
  it('gives a restrained page a high score with no marks', () => {
    const r = interimScore(
      page([
        el({ tag: 'h1', fontSize: 40, fontWeight: 600 }),
        el({}),
        el({ tag: 'a', interactive: true, color: 'rgb(91, 69, 224)' }),
      ]),
    );
    expect(r.score).toBe(100);
    expect(r.marks).toEqual([]);
  });
  it('marks low contrast, many sizes, hype and emoji', () => {
    const sizes = [10, 11, 12, 13, 15, 17, 19, 23, 29, 37].map((s) =>
      el({ fontSize: s, color: 'rgb(200, 200, 200)' }),
    );
    const r = interimScore(
      page([...sizes, el({ text: '🚀' })], 'A revolutionary way to supercharge your team'),
    );
    const rules = r.marks.map((m) => m.rule).sort();
    expect(rules).toEqual(['contrast', 'copy', 'emoji', 'type-scale']);
    expect(r.score).toBeLessThan(60);
  });
  it('checks touch targets only on small viewports', () => {
    const tiny = el({ tag: 'a', interactive: true, box: { x: 0, y: 0, w: 20, h: 16 } });
    expect(interimScore(page([tiny], 'x', 1440)).rules['targets']).toBeUndefined();
    expect(interimScore(page([tiny], 'x', 390)).rules['targets']).toBeLessThan(1);
  });
  it('scorePage delegates to the shared scoreSample engine (P1-12)', () => {
    const sample = page([el({})]);
    expect(scorePage(sample)).toEqual(scoreSample(sample));
  });
});
