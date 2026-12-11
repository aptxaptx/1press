import { describe, expect, it } from 'vitest';
import { canonicalVariant, pagePath, screenTitle } from '../lib/seo/titles';

describe('screen titles and canonicals', () => {
  it('adds the page path so two pages of one type differ', () => {
    expect(screenTitle('Stripe', 'pricing page', 'https://stripe.com/pricing')).toBe(
      'Stripe pricing page at /pricing',
    );
    expect(screenTitle('Stripe', 'pricing page', 'https://stripe.com/')).toBe(
      'Stripe pricing page',
    );
    expect(screenTitle('Stripe', 'pricing page', null)).toBe('Stripe pricing page');
    expect(pagePath('not a url')).toBeNull();
    expect(screenTitle('A', 'home page', `https://a.dev/${'x'.repeat(80)}`).length).toBeLessThan(
      70,
    );
  });
  it('picks the light, widest capture as canonical', () => {
    const v = [
      { id: 'a', viewport: 390, theme: 'light' },
      { id: 'b', viewport: 1440, theme: 'dark' },
      { id: 'c', viewport: 1440, theme: 'light' },
    ];
    expect(canonicalVariant(v, 'x')).toBe('c');
    expect(canonicalVariant([{ id: 'd', viewport: 768, theme: 'dark' }], 'x')).toBe('d');
    expect(canonicalVariant([], 'x')).toBe('x');
  });
});
