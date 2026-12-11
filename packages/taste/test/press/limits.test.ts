import { describe, expect, it } from 'vitest';
import {
  budgetState,
  checkPressLimit,
  normalizePressUrl,
  pressInputHash,
  secondsUntilUtcMidnight,
  visitorHash,
} from '../../src/press/limits';

describe('press limits', () => {
  it('allows three anonymous presses a day and offers sign-up on the fourth', () => {
    for (const used of [0, 1, 2])
      expect(checkPressLimit({ isMember: false, usedToday: used }).allowed).toBe(true);
    const fourth = checkPressLimit({ isMember: false, usedToday: 3 });
    expect(fourth).toMatchObject({ allowed: false, reason: 'signup', remaining: 0, limit: 3 });
  });

  it('allows ten member presses and then asks to wait', () => {
    expect(checkPressLimit({ isMember: true, usedToday: 9 })).toMatchObject({
      allowed: true,
      remaining: 1,
    });
    expect(checkPressLimit({ isMember: true, usedToday: 10 })).toMatchObject({
      allowed: false,
      reason: 'tomorrow',
    });
  });

  it('counts the time to the UTC reset', () => {
    expect(secondsUntilUtcMidnight(new Date('2026-12-11T23:59:00Z'))).toBe(60);
    expect(
      checkPressLimit({ isMember: false, usedToday: 0 }, new Date('2026-12-11T12:00:00Z')).resetsIn,
    ).toBe(12 * 3600);
  });
});

describe('AI budget', () => {
  it('stays live under budget and alerts at 80%', () => {
    expect(budgetState(100, 2000)).toMatchObject({ mode: 'live', alert: false });
    expect(budgetState(1600, 2000)).toMatchObject({ mode: 'live', alert: true });
  });

  it('falls back when the next press would cross the budget or there is no key', () => {
    expect(budgetState(1995, 2000, true, 12).mode).toBe('fallback');
    expect(budgetState(0, 2000, false).mode).toBe('fallback');
    expect(budgetState(0, 0).mode).toBe('fallback');
  });
});

describe('hashing and cache keys', () => {
  it('rotates visitor hashes daily and never contains the raw value', () => {
    const a = visitorHash('ip', '1.2.3.4', 's', new Date('2026-12-11T01:00:00Z'));
    const b = visitorHash('ip', '1.2.3.4', 's', new Date('2026-12-11T23:00:00Z'));
    const c = visitorHash('ip', '1.2.3.4', 's', new Date('2026-12-12T01:00:00Z'));
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).not.toContain('1.2.3.4');
    expect(visitorHash('cookie', '1.2.3.4', 's')).not.toBe(visitorHash('ip', '1.2.3.4', 's'));
  });

  it('normalizes URLs so equivalent inputs share a cache entry', () => {
    expect(normalizePressUrl('HTTPS://Acme.dev:443/pricing/?utm_source=x&b=2&a=1#top')).toBe(
      'https://acme.dev/pricing?a=1&b=2',
    );
    expect(normalizePressUrl('https://acme.dev')).toBe('https://acme.dev/');
    expect(pressInputHash({ url: 'https://acme.dev/?utm_campaign=1' })).toBe(
      pressInputHash({ url: 'https://ACME.dev' }),
    );
    expect(pressInputHash({ bytes: new Uint8Array([1, 2]) })).toMatch(/^f_[0-9a-f]{40}$/);
  });
});
