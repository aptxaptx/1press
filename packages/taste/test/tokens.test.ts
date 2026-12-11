import { describe, expect, it } from 'vitest';
import { EMPTY_TOKENS, parseWhyLines, tokensFromSystem } from '../src/tokens';

describe('tokensFromSystem', () => {
  it('falls back to empty tokens without a captured system', () => {
    expect(tokensFromSystem(null)).toEqual(EMPTY_TOKENS);
    expect(tokensFromSystem({} as never)).toEqual(EMPTY_TOKENS);
  });

  it('picks the most used color per role, fonts, grid spacing and sizes', () => {
    const t = tokensFromSystem({
      palette: [
        { hex: '#ffffff', role: 'background', share: 0.6 },
        { hex: '#fafafa', role: 'background', share: 0.1 },
        { hex: '#111111', role: 'text', share: 0.2 },
        { hex: '#5b45e0', role: 'accent', share: 0.05 },
      ],
      fonts: [
        { family: 'Inter Display', role: 'heading', share: 0.3 },
        { family: 'Inter', role: 'body', share: 0.7 },
      ],
      typeScale: [
        { size: 14, count: 40 },
        { size: 16, count: 90 },
        { size: 32, count: 4 },
      ],
      spacing: { base: 4, values: [1, 2, 8, 16, 16, 24, 6] },
      radius: [8, 4, 8],
      shadows: ['0 1px 2px rgba(0,0,0,.1)'],
    });
    expect(t.colors).toEqual({ bg: '#ffffff', text: '#111111', accent: '#5b45e0' });
    expect(t.fonts.heading).toBe('"Inter Display", system-ui, sans-serif');
    expect(t.fonts.body).toBe('Inter, system-ui, sans-serif');
    expect(t.typeScale).toEqual([14, 16, 32]);
    expect(t.spacing).toEqual([8, 16, 24]);
    expect(t.radius).toEqual([4, 8]);
    expect(t.shadow).toBe('0 1px 2px rgba(0,0,0,.1)');
  });
});

describe('parseWhyLines', () => {
  it('reads "Title: body #principle" lines and drops the rest', () => {
    const why = parseWhyLines(
      'One action: The plan button is the only filled control. #visual-hierarchy\nno colon here\nCalm: Two weights only.\n : empty',
    );
    expect(why).toEqual([
      {
        title: 'One action',
        body: 'The plan button is the only filled control.',
        principle: 'visual-hierarchy',
      },
      { title: 'Calm', body: 'Two weights only.', principle: 'visual-hierarchy' },
    ]);
  });

  it('keeps at most 5 points and reads the principle tag', () => {
    const lines = Array.from({ length: 7 }, (_, i) => `P${i}: body ${i} #typography`).join('\n');
    const why = parseWhyLines(lines);
    expect(why).toHaveLength(5);
    expect(why[0]?.principle).toBe('typography');
  });
});
