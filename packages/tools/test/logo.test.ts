import { describe, expect, it } from 'vitest';
import { cleanLogoName, generateLogos, isValidSvg, logoPrompt } from '../src/logo';

describe('generateLogos', () => {
  it('returns about 8 or more valid, monochrome concepts', () => {
    const logos = generateLogos('Northwind Labs');
    expect(logos.length).toBeGreaterThanOrEqual(8);
    expect(new Set(logos.map((l) => l.id)).size).toBe(logos.length);
    for (const l of logos) {
      expect(isValidSvg(l.svg)).toBe(true);
      expect(l.svg).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(l.svg).not.toMatch(/rgba?\(|hsla?\(/);
      expect(l.svg).toContain('currentColor');
      expect(l.name).toBe('Northwind Labs');
      expect(l.style.length).toBeGreaterThan(0);
    }
  });
  it('returns [] for an empty name', () => {
    expect(generateLogos('')).toEqual([]);
    expect(generateLogos('   ')).toEqual([]);
    expect(generateLogos('---')).toEqual([]);
  });
  it('escapes script tags and ampersands', () => {
    for (const l of generateLogos('<script>alert(1)</script> & Co')) {
      expect(isValidSvg(l.svg)).toBe(true);
      expect(l.svg).not.toContain('<script');
      expect(l.svg).not.toMatch(/&(?!(amp|lt|gt|quot|apos);)/);
    }
    expect(generateLogos('A&B')[0]?.svg).toContain('A&amp;B');
  });
  it('blocks attribute injection', () => {
    for (const l of generateLogos('x" onload="alert(1)')) {
      expect(isValidSvg(l.svg)).toBe(true);
      expect(l.svg).not.toMatch(/\sonload="/);
    }
  });
  it('caps names at 32 characters and can pick concepts', () => {
    expect(cleanLogoName('a'.repeat(50))).toHaveLength(32);
    const picked = generateLogos('Acme', { only: ['monogram-circle', 'nope'] });
    expect(picked.map((l) => l.id)).toEqual(['monogram-circle']);
    expect(picked[0]?.svg).toContain('>A</text>');
  });
});

describe('isValidSvg', () => {
  const ok =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0h10"/><g><circle r="1"/></g></svg>';
  it('accepts a clean svg', () => {
    expect(isValidSvg(ok)).toBe(true);
  });
  it.each([
    ['no xmlns', '<svg viewBox="0 0 10 10"></svg>'],
    ['no viewBox', '<svg xmlns="http://www.w3.org/2000/svg"></svg>'],
    [
      'script',
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><script>x</script></svg>',
    ],
    [
      'handler',
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path onclick="x" d="M0 0"/></svg>',
    ],
    [
      'external href',
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><use href="https://x.com/a.svg#b"/></svg>',
    ],
    [
      'js href',
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><a href="javascript:x"><path d="M0 0"/></a></svg>',
    ],
    [
      'unbalanced',
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><g><path d="M0 0"/></svg>',
    ],
    [
      'two roots',
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"></svg><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"></svg>',
    ],
    [
      'raw ampersand',
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><text>A & B</text></svg>',
    ],
    [
      'foreignObject',
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><foreignObject/></svg>',
    ],
  ])('rejects %s', (_label, s) => {
    expect(isValidSvg(s)).toBe(false);
  });
});

describe('logoPrompt', () => {
  it('includes the name, style and the svg', () => {
    const [first] = generateLogos('Acme');
    const p = logoPrompt(first!);
    expect(p).toContain('Acme');
    expect(p).toContain('currentColor');
    expect(p).toContain(first!.svg);
  });
});
