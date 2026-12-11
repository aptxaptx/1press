import { describe, expect, it } from 'vitest';
import {
  GLOSSARY,
  findTerm,
  glossaryTermJsonLd,
  linkGlossary,
  type GlossarySegment,
} from '../src/learn/glossary';
import { findHypeWords, hasEmoji } from '../src/learn/lessons';

const linked = (segs: GlossarySegment[]) =>
  segs.filter((s): s is { text: string; slug: string } => 'slug' in s);
const join = (segs: GlossarySegment[]) => segs.map((s) => s.text).join('');

describe('glossary data', () => {
  it('has about 40 terms with unique slugs and valid related links', () => {
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(40);
    const slugs = GLOSSARY.map((t) => t.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const t of GLOSSARY) {
      expect(t.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(t.short.length, t.slug).toBeGreaterThan(10);
      const sentences = t.body.split(/(?<=\.)\s+/).length;
      expect(sentences, t.slug).toBeGreaterThanOrEqual(2);
      expect(sentences, t.slug).toBeLessThanOrEqual(4);
      for (const r of t.related) expect(findTerm(r), `${t.slug} -> ${r}`).toBeDefined();
      expect(findHypeWords(`${t.short} ${t.body}`), t.slug).toEqual([]);
      expect(hasEmoji(`${t.short} ${t.body}`), t.slug).toBe(false);
    }
  });

  it('has no alias claimed by two terms', () => {
    const seen = new Map<string, string>();
    for (const t of GLOSSARY) {
      for (const form of [t.term, ...t.aliases]) {
        const k = form.toLowerCase();
        expect(seen.get(k) ?? t.slug, `${form} in ${t.slug} and ${seen.get(k)}`).toBe(t.slug);
        seen.set(k, t.slug);
      }
    }
  });

  it('covers the required terms', () => {
    for (const slug of [
      'hierarchy',
      'contrast',
      'focal-point',
      'x-height',
      'fitts-law',
      'hicks-law',
      'jakobs-law',
      'design-tokens',
      'wcag',
      'skeleton',
    ]) {
      expect(findTerm(slug), slug).toBeDefined();
    }
    expect(findTerm('nope')).toBeUndefined();
  });

  it('produces DefinedTerm structured data', () => {
    const ld = glossaryTermJsonLd(findTerm('hierarchy')!, 'https://1press.com/glossary/hierarchy');
    expect(ld['@type']).toBe('DefinedTerm');
    expect(ld.name).toBe('Hierarchy');
  });
});

describe('linkGlossary', () => {
  it('links the first occurrence only and preserves text', () => {
    const text = 'Contrast builds hierarchy. More contrast, more hierarchy.';
    const segs = linkGlossary(text, { alreadyLinked: new Set() });
    expect(join(segs)).toBe(text);
    expect(linked(segs)).toEqual([
      { text: 'Contrast', slug: 'contrast' },
      { text: 'hierarchy', slug: 'hierarchy' },
    ]);
  });

  it('never links a term twice per page across calls', () => {
    const page = new Set<string>();
    const a = linkGlossary('Whitespace groups things.', { alreadyLinked: page });
    const b = linkGlossary('Whitespace again, and a grid.', { alreadyLinked: page });
    const c = linkGlossary('White space, grid, whitespace.', { alreadyLinked: page });
    expect(linked(a).map((s) => s.slug)).toEqual(['whitespace']);
    expect(linked(b).map((s) => s.slug)).toEqual(['grid']);
    expect(linked(c)).toEqual([]);
    expect([...page].sort()).toEqual(['grid', 'whitespace']);
  });

  it('matches whole words only', () => {
    expect(
      linked(linkGlossary('A contrastive analysis of modals.', { alreadyLinked: new Set() })),
    ).toEqual([{ text: 'modals', slug: 'modal' }]);
    expect(linked(linkGlossary('Subgrid and gridlines.', { alreadyLinked: new Set() }))).toEqual(
      [],
    );
  });

  it('is case-insensitive and keeps the original casing', () => {
    expect(linked(linkGlossary('VISUAL HIERARCHY matters', { alreadyLinked: new Set() }))).toEqual([
      { text: 'VISUAL HIERARCHY', slug: 'hierarchy' },
    ]);
  });

  it('prefers the longest alias', () => {
    const segs = linkGlossary('Check the contrast ratio, then the contrast.', {
      alreadyLinked: new Set(),
    });
    expect(linked(segs)).toEqual([
      { text: 'contrast ratio', slug: 'contrast-ratio' },
      { text: 'contrast', slug: 'contrast' },
    ]);
    expect(linked(linkGlossary('A sans-serif or a serif.', { alreadyLinked: new Set() }))).toEqual([
      { text: 'sans-serif', slug: 'sans-serif' },
      { text: 'serif', slug: 'serif' },
    ]);
  });

  it('links aliases, apostrophe variants and skips common bare words', () => {
    const segs = linkGlossary('Set the line height and follow Fitts’s law. Leading the way.', {
      alreadyLinked: new Set(),
    });
    expect(linked(segs)).toEqual([
      { text: 'line height', slug: 'leading' },
      { text: 'Fitts’s law', slug: 'fitts-law' },
    ]);
  });

  it('respects exclude', () => {
    const page = new Set<string>();
    const segs = linkGlossary('Hierarchy uses contrast.', {
      exclude: ['hierarchy'],
      alreadyLinked: page,
    });
    expect(linked(segs).map((s) => s.slug)).toEqual(['contrast']);
    expect(page.has('hierarchy')).toBe(false);
  });

  it('returns one plain segment when nothing matches', () => {
    expect(linkGlossary('Nothing to see.', { alreadyLinked: new Set() })).toEqual([
      { text: 'Nothing to see.' },
    ]);
    expect(linkGlossary('', { alreadyLinked: new Set() })).toEqual([]);
  });
});
