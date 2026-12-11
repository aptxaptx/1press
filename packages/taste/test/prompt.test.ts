import { describe, expect, it } from 'vitest';
import {
  buildPrompt,
  buildVariants,
  creditLine,
  PROMPT_TOOLS,
  screenNoun,
  tokensToCss,
  tokensToJson,
  type PromptInput,
} from '../src/prompt';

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

describe('prompt generators', () => {
  it('builds the shared prompt', () => {
    expect(buildPrompt(input)).toMatchSnapshot();
  });

  it.each(PROMPT_TOOLS)('builds the %s variant', (tool) => {
    expect(buildVariants(input)[tool]).toMatchSnapshot();
  });

  it('credits the source and links back in every output', () => {
    const outputs = [
      buildPrompt(input),
      ...Object.values(buildVariants(input)),
      tokensToCss(input.tokens, input),
      tokensToJson(input.tokens, input),
    ];
    for (const o of outputs) {
      expect(o).toContain('Linear');
      expect(o).toContain(LINK);
    }
  });

  it('formats CSS variables with stable names', () => {
    const css = tokensToCss(input.tokens, input);
    expect(css).toMatch(/^\/\* Pattern "Calm three-tier pricing" from Linear/);
    expect(css).toContain('--accent-primary: #5e6ad2;');
    expect(css).toContain('--text-4: 48px;');
    expect(css).toContain('--radius-2: 12px;');
  });

  it('formats JSON with a credit block and keeps it parseable', () => {
    const json = JSON.parse(tokensToJson(input.tokens, { ...input, creator: 'ana' }));
    expect(json.$credit).toEqual({
      text: `Pattern "Calm three-tier pricing" from Linear by @ana, curated on 1press: ${LINK}`,
      source: 'Linear',
      url: LINK,
      creator: '@ana',
    });
    expect(json.typeScale).toEqual([14, 16, 24, 48]);
  });

  it('names screens naturally and credits creators', () => {
    expect(screenNoun('pricing')).toBe('pricing page');
    expect(screenNoun('sign-in')).toBe('sign in page');
    expect(screenNoun('checkout-flow')).toBe('checkout flow');
    expect(creditLine({ ...input, creator: 'ana' })).toContain('by @ana');
  });

  it('cannot break out of the CSS comment', () => {
    expect(tokensToCss(input.tokens, { ...input, title: 'x */ body{}' })).not.toMatch(
      /x \*\/ body/,
    );
  });
});
