import { describe, expect, it } from 'vitest';
import {
  detectKind,
  findEmoji,
  parseCode,
  parseFontSize,
  tailwindColor,
  MAX_INPUT,
} from '../src/check';
import { AI_LANDING, PLAIN_HTML, RESTRAINED_CSS } from './check-fixtures';

describe('detectKind', () => {
  it('uses the filename first', () => {
    expect(detectKind('', 'a.css')).toBe('css');
    expect(detectKind('', 'App.tsx')).toBe('jsx');
    expect(detectKind('', 'Page.vue')).toBe('html');
  });
  it('sniffs content', () => {
    expect(detectKind(AI_LANDING)).toBe('jsx');
    expect(detectKind(PLAIN_HTML)).toBe('html');
    expect(detectKind(RESTRAINED_CSS)).toBe('css');
    expect(detectKind('just some words')).toBe('text');
  });
});

describe('parseFontSize', () => {
  it('handles px, rem, em, pt and clamp', () => {
    expect(parseFontSize('14px')).toBe(14);
    expect(parseFontSize('1.25rem')).toBe(20);
    expect(parseFontSize('2em')).toBe(32);
    expect(parseFontSize('12pt')).toBe(16);
    expect(parseFontSize('clamp(1rem, 24px, 3rem)')).toBe(24);
    expect(parseFontSize('clamp(16px, 2vw + 1rem, 48px)')).toBe(32);
    expect(parseFontSize('larger')).toBeNull();
  });
});

describe('tailwindColor', () => {
  it('knows the 500 steps and approximates others', () => {
    expect(tailwindColor('indigo', '500')).toEqual({ r: 99, g: 102, b: 241, a: 1 });
    const g400 = tailwindColor('gray', '400');
    expect(g400).not.toBeNull();
    expect(tailwindColor('nope', '500')).toBeNull();
  });
});

describe('findEmoji', () => {
  it('finds emoji and skips typographic symbols', () => {
    expect(findEmoji('Launch 🚀 now ✨')).toEqual(['🚀', '✨']);
    expect(findEmoji('Acme(c) © 2025 ™ ®')).toEqual([]);
  });
});

describe('parseCode on the AI landing page', () => {
  const f = parseCode(AI_LANDING, 'Landing.tsx');
  it('reads Tailwind sizes and weights', () => {
    expect(new Set(f.fontSizes)).toEqual(new Set([12, 60, 20, 18, 14, 36, 24, 16]));
    expect(f.fontWeights).toContain(800);
    expect(f.fontWeights).toContain(300);
  });
  it('finds gradients, emoji, eyebrows and effects', () => {
    expect(f.gradients.length).toBeGreaterThanOrEqual(2);
    expect(f.ai.purpleGradient).toBe(true);
    expect(f.ai.gradientText).toBe(true);
    expect(f.ai.centeredHero).toBe(true);
    expect(f.ai.roundedShadowCards).toBeGreaterThanOrEqual(1);
    expect(f.emoji).toEqual(expect.arrayContaining(['🚀', '✨', '🔒']));
    expect(f.eyebrows.length).toBe(1);
    expect(f.effects.some((e) => e.includes('animate-pulse'))).toBe(true);
    expect(f.effects.some((e) => e.includes('backdrop-blur'))).toBe(true);
  });
  it('collects copy from data arrays and headings', () => {
    expect(f.texts).toContain('Supercharge your workflow with AI-powered magic.');
    expect(f.headings).toContain('Supercharge your workflow');
    expect(f.buttons[0]).toContain('Get started free');
  });
  it('finds small targets, removed outlines and spacing', () => {
    expect(f.smallTargets.length).toBe(1);
    expect(f.focus.removed).toBe(true);
    expect(f.spacing).toContain(28);
    expect(f.spacing).toContain(50);
  });
  it('pairs text with the nearest background', () => {
    const gray = f.colorPairs.find((p) => p.where.includes('text-gray-600'));
    expect(gray).toBeDefined();
  });
});

describe('parseCode on restrained CSS', () => {
  const f = parseCode(RESTRAINED_CSS, 'styles.css');
  it('resolves custom properties', () => {
    expect(f.colorPairs.length).toBeGreaterThan(0);
    expect(f.fontFamilies).toEqual(expect.arrayContaining(['bricolage grotesque', 'fraunces']));
  });
  it('sees states and focus replacement', () => {
    expect(f.states.hover).toBeGreaterThan(0);
    expect(f.states.disabled).toBeGreaterThan(0);
    expect(f.focus.replaced).toBe(true);
    expect(f.colors.find((c) => c.source === '--danger')?.semantic).toBe(true);
  });
});

describe('parseCode robustness', () => {
  it('does not throw on empty or odd input', () => {
    for (const input of [
      '',
      '   ',
      null,
      undefined,
      42,
      {},
      '<<<<>>>>',
      '{{{{',
      '<div className={',
      '\u0000\u0001\u0002<a',
      '}}}}{{{{;;;:::',
    ]) {
      expect(() => parseCode(input)).not.toThrow();
    }
  });
  it('does not throw on binary garbage', () => {
    let s = '';
    let x = 12345;
    for (let i = 0; i < 50_000; i++) {
      x = (x * 1103515245 + 12345) & 0x7fffffff;
      s += String.fromCharCode(x % 0xffff);
    }
    expect(() => parseCode(s)).not.toThrow();
  });
  it('truncates input over 200 KB', () => {
    const big = '.a { color: #111; }\n'.repeat(15_000);
    const f = parseCode(big);
    expect(f.truncated).toBe(true);
    expect(f.length).toBe(big.length);
    expect(big.length).toBeGreaterThan(MAX_INPUT);
  });
});
