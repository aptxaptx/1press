import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { dHash, hamming, isNearDuplicate, textOverlap } from '../src/discover/near-dup';

const page = (bars: number[], bg = '#ffffff') =>
  sharp({ create: { width: 1440, height: 900, channels: 3, background: bg } })
    .composite(
      bars.map((y) => ({
        input: { create: { width: 800, height: 60, channels: 3, background: '#1c1b3a' } },
        left: 200,
        top: y,
      })),
    )
    .png()
    .toBuffer();

describe('near-duplicate pages', () => {
  it('hashes identical layouts the same and different layouts apart', async () => {
    const a = await dHash(await page([100, 400]));
    const b = await dHash(
      await sharp(await page([100, 400]))
        .jpeg({ quality: 60 })
        .toBuffer(),
    );
    const c = await dHash(await page([600, 800]));
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    expect(hamming(a, b)).toBeLessThanOrEqual(2);
    expect(hamming(a, c)).toBeGreaterThan(8);
  });
  it('measures word overlap', () => {
    expect(textOverlap('Pricing for teams', 'pricing for TEAMS')).toBe(1);
    expect(textOverlap('a b c d', 'a b')).toBe(0.5);
    expect(textOverlap('', '')).toBe(1);
  });
  it('needs both the look and the words to match', async () => {
    const hash = await dHash(await page([100, 400]));
    const login = 'Log in to Acme Continue with Google Continue with email No account? Sign up';
    const signup =
      'Create your Acme account Continue with Google Continue with email Already have one? Log in';
    expect(isNearDuplicate({ hash, text: login }, { hash, text: login })).toBe(true);
    expect(isNearDuplicate({ hash, text: login }, { hash, text: signup })).toBe(false);
    const other = await dHash(await page([600, 800]));
    expect(isNearDuplicate({ hash, text: login }, { hash: other, text: login })).toBe(false);
  });
});
