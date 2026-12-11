import { describe, expect, it } from 'vitest';
import { loadLessons } from '../src/learn/load';
import { GLOSSARY } from '../src/learn/glossary';
import { LESSON_PRINCIPLES, PRINCIPLE_ALIASES, resolvePrinciple } from '../src/learn/principles';

/** Principle slugs the seed patterns use today (services/mcp seed and engine first patterns). */
const SEED_PRINCIPLES = [
  'anchoring',
  'chat-ui',
  'contrast',
  'data-density',
  'feedback',
  'forms',
  'goal-gradient',
  'hicks-law',
  'navigation',
  'one-primary-action',
  'progressive-disclosure',
  'restraint',
  'spacing',
  'typography',
  'visual-hierarchy',
];

describe('principle resolution (P8-12)', () => {
  const lessons = loadLessons();
  const keys = new Set(lessons.map((l) => l.key));
  const terms = new Set(GLOSSARY.map((t) => t.slug));

  it('maps every lesson principle frontmatter to its lesson', () => {
    for (const l of lessons) {
      if (!l.principle) continue;
      expect(LESSON_PRINCIPLES[l.principle], l.key).toBe(l.key);
    }
  });

  it('every lesson principle and alias points at something that exists', () => {
    for (const key of Object.values(LESSON_PRINCIPLES)) expect(keys.has(key), key).toBe(true);
    for (const [slug, a] of Object.entries(PRINCIPLE_ALIASES)) {
      if (a.lesson) expect(keys.has(a.lesson), slug).toBe(true);
      if (a.term) expect(terms.has(a.term), slug).toBe(true);
    }
  });

  it('every why-point slug used by seed patterns resolves', () => {
    for (const slug of SEED_PRINCIPLES) expect(resolvePrinciple(slug), slug).not.toBeNull();
  });

  it('resolves lesson keys, glossary slugs and loose spellings', () => {
    expect(resolvePrinciple('foundations/color')?.href).toBe('/learn/foundations/color');
    expect(resolvePrinciple('wcag')?.href).toBe('/glossary/wcag');
    expect(resolvePrinciple('Visual Hierarchy')?.href).toBe('/learn/foundations/visual-hierarchy');
    expect(resolvePrinciple('no-such-thing')).toBeNull();
  });
});
