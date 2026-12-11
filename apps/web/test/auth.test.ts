import { describe, expect, it } from 'vitest';
import {
  hashSecret,
  newApiKey,
  normalizeEmail,
  pkcePair,
  safeNext,
  signMagicToken,
  signSessionValue,
  verifyMagicToken,
  verifySessionValue,
} from '../lib/auth/tokens';

const S = 'test-secret';
const UID = '6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f';
const T0 = Date.UTC(2026, 11, 11);

describe('session cookie', () => {
  it('round-trips a user id', () => {
    expect(verifySessionValue(S, signSessionValue(S, UID, T0), T0)).toBe(UID);
  });
  it('rejects a wrong secret, a tampered id and an expired value', () => {
    const v = signSessionValue(S, UID, T0, 1);
    expect(verifySessionValue('other', v, T0)).toBeNull();
    expect(verifySessionValue(S, v.replace(UID, UID.replace('6f', '7f')), T0)).toBeNull();
    expect(verifySessionValue(S, v, T0 + 2 * 86_400_000)).toBeNull();
    expect(verifySessionValue(S, 'garbage', T0)).toBeNull();
    expect(verifySessionValue(S, undefined, T0)).toBeNull();
  });
  it('never accepts a magic link token as a session', () => {
    expect(verifySessionValue(S, signMagicToken(S, 'a@b.co', T0), T0)).toBeNull();
  });
});

describe('mock magic link', () => {
  it('round-trips a normalized email and expires', () => {
    const t = signMagicToken(S, 'dev@1press.com', T0, 15);
    expect(verifyMagicToken(S, t, T0 + 60_000)).toBe('dev@1press.com');
    expect(verifyMagicToken(S, t, T0 + 16 * 60_000)).toBeNull();
    expect(verifyMagicToken('other', t, T0)).toBeNull();
  });
  it('never accepts a session value as a magic link', () => {
    expect(verifyMagicToken(S, signSessionValue(S, UID, T0), T0)).toBeNull();
  });
  it('normalizes and validates emails', () => {
    expect(normalizeEmail('  Dev@1Press.com ')).toBe('dev@1press.com');
    expect(normalizeEmail('nope')).toBeNull();
    expect(normalizeEmail('a b@c.d')).toBeNull();
  });
});

describe('safeNext', () => {
  it('keeps same-site paths and drops everything else', () => {
    expect(safeNext('/me/keys')).toBe('/me/keys');
    expect(safeNext('//evil.com')).toBe('/me');
    expect(safeNext('/\\evil.com')).toBe('/me');
    expect(safeNext('https://evil.com')).toBe('/me');
    expect(safeNext(null, '/')).toBe('/');
  });
});

describe('API keys match the Rust service', () => {
  it('hashes pepper:secret as hex sha256 (same vector as services/mcp/src/auth.rs)', () => {
    expect(hashSecret('dev-pepper-not-secret', '0123456789abcdef')).toBe(
      'bc202f1db974d89ce21efe78ae8e7506c451f2c3c65da1224cc62987a5569e6a',
    );
  });
  it('issues 1p_<8 alnum>_<secret> keys whose secret hashes to the stored hash', () => {
    for (let i = 0; i < 50; i++) {
      const k = newApiKey('p');
      const m = /^1p_([A-Za-z0-9]{8})_([A-Za-z0-9_-]{16,})$/.exec(k.full);
      expect(m).not.toBeNull();
      expect(m![1]).toBe(k.prefix);
      expect(hashSecret('p', m![2]!)).toBe(k.hash);
    }
  });
});

describe('pkce', () => {
  it('makes an S256 challenge of the verifier', () => {
    const { verifier, challenge } = pkcePair();
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(challenge).not.toBe(verifier);
  });
});
