import { describe, expect, it } from 'vitest';
import { dnaSummary, dnaUrl, hueName } from '../../src/press/dna';

describe('Taste DNA summary', () => {
  it('describes a light, airy serif site with one green accent', () => {
    expect(
      dnaSummary({
        theme: 'light',
        palette: [
          { hex: '#fbfaf7', role: 'canvas', share: 0.7 },
          { hex: '#1c1b1a', role: 'ink', share: 0.2 },
          { hex: '#1f8a5b', role: 'accent', share: 0.1 },
        ],
        type: {
          head: { family: 'Fraunces', weight: 500, serif: true },
          body: { family: 'Inter', weight: 400, serif: false },
          sizes: [16],
          weights: [400, 500],
        },
        rhythm: { grid: 8, radius: 12, pill: false, density: 'airy' },
      }),
    ).toBe('Light and airy, a serif voice with one green accent and soft 12px corners.');
  });

  it('describes a dark, dense sans site with two accents and pill controls', () => {
    expect(
      dnaSummary({
        theme: 'dark',
        palette: [
          { hex: '#0f1011', role: 'canvas', share: 0.8 },
          { hex: '#635fdc', role: 'accent', share: 0.1 },
          { hex: '#e2a336', role: 'accent-2', share: 0.1 },
        ],
        type: {
          head: { family: 'Inter', weight: 700, serif: false },
          body: { family: 'Inter', weight: 400, serif: false },
          sizes: [14],
          weights: [400, 700],
        },
        rhythm: { grid: 4, radius: 6, pill: true, density: 'compact' },
      }),
    ).toBe(
      'Dark and dense, a bold sans voice with violet and orange accents and pill-shaped controls.',
    );
  });

  it('names hues and builds the capture URL', () => {
    expect(hueName('#1f6fd6')).toBe('blue');
    expect(hueName('#777777')).toBe('neutral');
    expect(dnaUrl('stripe.com')).toBe('https://stripe.com/');
    expect(dnaUrl('stripe.com', 'http://127.0.0.1:9/')).toBe('http://127.0.0.1:9/');
  });
});
