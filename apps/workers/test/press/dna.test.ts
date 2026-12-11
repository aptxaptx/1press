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

import { dnaPalette } from '../../src/press/dna';
import type { PageSample, StyleSample } from '@1press/taste/sample';

function el(p: Partial<StyleSample>): StyleSample {
  return {
    tag: 'div',
    text: '',
    box: { x: 0, y: 0, w: 100, h: 20 },
    fontFamily: 'Arial',
    fontSize: 16,
    fontWeight: 400,
    lineHeight: null,
    letterSpacing: null,
    textTransform: 'none',
    color: '#000000',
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

describe('Taste DNA palette roles', () => {
  it('keeps white hero text and a dark footer out of ink and surface on a light page', () => {
    const sample: PageSample = {
      url: 'https://x.test/',
      title: '',
      viewport: { width: 1440, height: 900 },
      theme: 'light',
      headings: [],
      text: '',
      focusVisible: null,
      rootVars: {},
      elements: [
        el({ tag: 'body', backgroundColor: '#fafafa', box: { x: 0, y: 0, w: 1440, h: 3000 } }),
        el({
          tag: 'h1',
          text: 'A very long white hero headline over a gradient',
          color: '#ffffff',
          fontSize: 64,
        }),
        el({ tag: 'footer', backgroundColor: '#111111', box: { x: 0, y: 2800, w: 1440, h: 200 } }),
        el({ tag: 'div', backgroundColor: '#eeeeee', box: { x: 0, y: 900, w: 400, h: 300 } }),
        el({ tag: 'p', text: 'Body copy in near black that runs a while', color: '#222222' }),
        el({ tag: 'p', text: 'Muted secondary copy', color: '#666666' }),
        el({
          tag: 'a',
          text: 'Start',
          color: '#ffffff',
          backgroundColor: '#3366ff',
          interactive: true,
        }),
      ],
    };
    const roles = Object.fromEntries(dnaPalette(sample).map((c) => [c.role, c.hex]));
    expect(roles.canvas).toBe('#fafafa');
    expect(roles.ink).toBe('#222222');
    expect(roles.accent).toBe('#3366ff');
    expect(roles.surface).toBe('#eeeeee');
    expect(roles.muted).toBe('#666666');
  });
});
