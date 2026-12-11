import { describe, expect, it } from 'vitest';
import { normalizeDomain } from '../src/domain';

describe('normalizeDomain', () => {
  it('reduces urls to a bare lowercase hostname', () => {
    expect(normalizeDomain('stripe.com')).toBe('stripe.com');
    expect(normalizeDomain('  Stripe.COM ')).toBe('stripe.com');
    expect(normalizeDomain('https://www.stripe.com/pricing?x=1#top')).toBe('stripe.com');
    expect(normalizeDomain('http://linear.app/')).toBe('linear.app');
    expect(normalizeDomain('docs.github.com/en')).toBe('docs.github.com');
    expect(normalizeDomain('example.com.')).toBe('example.com');
    expect(normalizeDomain('shop.example.co.uk:8080/x')).toBe('shop.example.co.uk');
  });

  it('converts international names to punycode', () => {
    expect(normalizeDomain('bücher.de')).toBe('xn--bcher-kva.de');
  });

  it('rejects things that are not public domain names', () => {
    for (const bad of [
      '',
      '   ',
      'localhost',
      'stripe',
      '127.0.0.1',
      'http://10.0.0.1',
      '[::1]',
      'ftp://stripe.com',
      'javascript:alert(1)',
      'stripe com',
      'user:pass@stripe.com',
      'exa_mple.com',
      '-bad.com',
    ]) {
      expect(normalizeDomain(bad), bad).toBeNull();
    }
  });
});
