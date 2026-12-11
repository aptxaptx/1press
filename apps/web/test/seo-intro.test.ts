import { describe, expect, it } from 'vitest';
import { introPath, parseIntro } from '../lib/seo/intro';

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

describe('hub intros', () => {
  it('needs at least 3 embedded screens and reads the author line', () => {
    const ok = parseIntro(
      `author: Dennis\n\nGood pricing pages show one recommended plan.\n\n![One filled button](screen:${id(1)})\n\n![Prices at headline size](screen:${id(2)})\n\n![Yearly toggle next to prices](screen:${id(3)})\n`,
    );
    expect(ok?.author).toBe('Dennis');
    expect(ok?.screenIds).toHaveLength(3);
    expect(parseIntro(`Text only.\n\n![a](screen:${id(1)})`)).toBeNull();
    expect(parseIntro('')).toBeNull();
  });
  it('only maps known kinds and safe slugs to files', () => {
    expect(introPath('examples', 'pricing')).toBe('examples/pricing.md');
    expect(introPath('examples', '../secrets')).toBeNull();
    expect(introPath('weekly' as never, 'x')).toBeNull();
  });
});
