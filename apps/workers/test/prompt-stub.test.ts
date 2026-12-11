import { describe, expect, it } from 'vitest';
import { buildPrompt, buildVariants, PROMPT_TOOLS, screenNoun } from '../src/seed/prompt-stub';

const input = {
  slug: 'linear-pricing',
  title: 'Three-plan pricing with a quiet comparison table',
  appName: 'Linear',
  screenType: 'pricing',
  tokens: {
    colors: { bg: '#08090a', text: '#f7f8f8', accent: '#5e6ad2' },
    fonts: { heading: 'Inter', body: 'Inter' },
    typeScale: [13, 15, 20, 48],
    spacing: [4, 8, 16, 32],
    radius: [6, 12],
  },
  why: [{ title: 'One emphasis', body: 'Only the middle plan is highlighted.' }],
  structure: ['Header with plan toggle', 'Three plan cards', 'Comparison table'],
};

describe('prompt stub', () => {
  it('includes structure, tokens and the credit line', () => {
    const p = buildPrompt(input);
    expect(p).toContain('1. Header with plan toggle');
    expect(p).toMatch(/^Build a pricing page in the spirit of Linear's/);
    expect(p).toContain('--accent: #5e6ad2;');
    expect(p).toContain('--text-4: 48px;');
    expect(p).toContain('https://1press.com/p/linear-pricing');
    expect(p).toContain('Do not copy their logo');
  });
  it('has a variant per tool, each credited', () => {
    const v = buildVariants(input);
    expect(Object.keys(v)).toEqual([...PROMPT_TOOLS]);
    for (const t of PROMPT_TOOLS) expect(v[t]).toContain('curated on 1press');
  });
});

describe('screenNoun', () => {
  it('names the screen', () => {
    expect(screenNoun('sign-in')).toBe('sign in page');
    expect(screenNoun('paywall-modal')).toBe('paywall modal');
    expect(screenNoun('pricing-page')).toBe('pricing page');
  });
});
