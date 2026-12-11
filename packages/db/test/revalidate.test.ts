import { describe, expect, it } from 'vitest';
import { signRevalidate, verifyRevalidate } from '../src/revalidate';

describe('signed revalidation', () => {
  const now = Date.UTC(2026, 11, 11, 12);
  const ts = Math.floor(now / 1000);
  const body = JSON.stringify({ apps: ['linear'] });
  const sig = signRevalidate('s3cret-s3cret', body, ts);

  it('accepts a fresh, correctly signed body', () => {
    expect(verifyRevalidate('s3cret-s3cret', body, String(ts), sig, now)).toBe(true);
  });
  it('refuses a changed body, wrong secret, stale or future timestamp, or junk', () => {
    expect(
      verifyRevalidate('s3cret-s3cret', body.replace('linear', 'jira'), String(ts), sig, now),
    ).toBe(false);
    expect(verifyRevalidate('other', body, String(ts), sig, now)).toBe(false);
    expect(verifyRevalidate('s3cret-s3cret', body, String(ts), sig, now + 301_000)).toBe(false);
    expect(verifyRevalidate('s3cret-s3cret', body, String(ts), sig, now - 301_000)).toBe(false);
    expect(verifyRevalidate('s3cret-s3cret', body, null, sig, now)).toBe(false);
    expect(verifyRevalidate('s3cret-s3cret', body, String(ts), 'zz', now)).toBe(false);
    expect(verifyRevalidate('', body, String(ts), sig, now)).toBe(false);
  });
});
