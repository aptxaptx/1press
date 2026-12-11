import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILDER_TOOL_LABELS, BUILDER_TOOLS, builderVariants } from '../src/builders';
import { creditLine, type PromptInput } from '../src/prompt';

const input: PromptInput = {
  slug: 'linear-pricing',
  title: 'Calm three-tier pricing',
  appName: 'Linear',
  screenType: 'pricing',
  tokens: {
    colors: { canvas: '#f7f8f8', ink: '#08090a', accentPrimary: '#5e6ad2' },
    fonts: { heading: 'Inter Display, sans-serif', body: 'Inter, sans-serif' },
    typeScale: [14, 16, 24, 48],
    spacing: [4, 8, 16, 32],
    radius: [6, 12],
    shadow: '0 1px 2px rgba(0,0,0,.06)',
  },
  why: [{ title: 'One loud plan', body: 'Only the recommended tier uses the accent.' }],
  structure: ['Headline and yearly toggle', 'Three plan cards', 'Comparison table', 'FAQ'],
};
const LINK = 'https://1press.com/p/linear-pricing';

/** The hype words the taste checker flags, read from the tools package so the lists never drift. */
function hypeWords(): string[] {
  const src = readFileSync(new URL('../../tools/src/check/rules.ts', import.meta.url), 'utf8');
  const block = /CODE_HYPE_WORDS = \[([\s\S]*?)\];/.exec(src)?.[1] ?? '';
  return [...block.matchAll(/'([^']+)'/g)].map((m) => m[1] as string);
}
const HYPE = hypeWords();
const hypeIn = (text: string) =>
  HYPE.filter((w) =>
    new RegExp(`(?<![\\w-])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`, 'i').test(text),
  );

describe('builder prompt variants', () => {
  const variants = builderVariants(input);

  it('covers every builder with a label', () => {
    expect(Object.keys(variants)).toEqual([...BUILDER_TOOLS]);
    expect(Object.keys(BUILDER_TOOL_LABELS)).toEqual([...BUILDER_TOOLS]);
  });

  it.each(BUILDER_TOOLS)('builds the %s variant', (tool) => {
    expect(variants[tool]).toMatchSnapshot();
  });

  it.each(BUILDER_TOOLS)('%s: ends with the credit line and links back', (tool) => {
    const v = variants[tool];
    expect(v.endsWith(creditLine(input))).toBe(true);
    expect(v).toContain(LINK);
    expect(builderVariants({ ...input, creator: 'ana' })[tool]).toContain('by @ana');
  });

  it.each(BUILDER_TOOLS)('%s: carries the tokens, structure and why points', (tool) => {
    const v = variants[tool];
    for (const s of [
      '--accent-primary: #5e6ad2;',
      '--canvas: #f7f8f8;',
      '--font-heading: Inter Display, sans-serif;',
      '--text-4: 48px;',
      '--space-4: 32px;',
      '--radius-2: 12px;',
      '--shadow: 0 1px 2px rgba(0,0,0,.06);',
      '1. Headline and yearly toggle',
      '4. FAQ',
      'One loud plan',
    ]) {
      expect(v).toContain(s);
    }
  });

  it.each(BUILDER_TOOLS)('%s: stays short, plain and free of emoji and hype', (tool) => {
    const v = variants[tool];
    expect(v.length).toBeLessThan(2500);
    expect(v).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(hypeIn(v)).toEqual([]);
  });

  it('reads the hype list from the taste checker', () => {
    expect(HYPE.length).toBeGreaterThan(20);
    expect(hypeIn('A seamless, magical flow')).toEqual(['seamless', 'magical']);
  });

  it('tunes each variant to its builder, not only the first line', () => {
    expect(variants.lovable).toContain('src/index.css');
    expect(variants.lovable).toContain('ask me before you build');
    expect(variants.v0).toContain('app/globals.css');
    expect(variants.v0).toContain('- --primary: #5e6ad2 (accentPrimary)');
    expect(variants.v0).toContain('- --background: #f7f8f8 (canvas)');
    expect(variants.v0).toContain('- --radius: 6px');
    expect(variants.bolt).toContain('First list the files');
    expect(variants.replit).toContain('wait for my approval');
    // Replit asks for positive phrasing: no "do not" instructions.
    expect(variants.replit).not.toMatch(/\b(do not|don't|never)\b/i);
    const bodies = BUILDER_TOOLS.map((t) => variants[t].split('\n').slice(1).join('\n'));
    expect(new Set(bodies).size).toBe(BUILDER_TOOLS.length);
  });

  it('is deterministic and skips the shadcn map when no color names a role', () => {
    expect(builderVariants(input)).toEqual(variants);
    const plain = builderVariants({
      ...input,
      tokens: { ...input.tokens, colors: { a: '#000' }, radius: [] },
    });
    expect(plain.v0).not.toContain('Set the shadcn theme variables');
  });
});
