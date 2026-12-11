/**
 * Principle slugs used by pattern why points (patterns.why[].principle) resolve here to a
 * lesson or a glossary term, so every why point links somewhere real (P8-12).
 *
 * Resolution order: a lesson whose `principle` frontmatter matches, then a lesson key
 * ("track/slug"), then an alias below, then a glossary term. Unknown slugs return null and the
 * content test fails, so new slugs need a home before patterns ship them.
 */
import { GLOSSARY } from './glossary';

/** Lesson principle -> lesson key. Kept in sync with content/lessons frontmatter by a test. */
export const LESSON_PRINCIPLES: Record<string, string> = {
  'visual-hierarchy': 'foundations/visual-hierarchy',
  grids: 'foundations/grids',
  typography: 'foundations/typography',
  color: 'foundations/color',
  spacing: 'foundations/spacing',
  gestalt: 'principles/gestalt',
  'laws-of-ux': 'principles/laws-of-ux',
  heuristics: 'principles/heuristics',
  states: 'interaction/states',
  feedback: 'interaction/feedback',
  forms: 'interaction/forms',
  accessibility: 'platforms/accessibility',
  'web-conventions': 'platforms/web',
  'swiss-style': 'history/swiss-style',
  'good-design-principles': 'history/dieter-rams',
  'ai-default-look': 'ai-era/ai-default-look',
  'chat-ui': 'ai-era/chat-ui',
};

/** Common why-point vocabulary that has no lesson of its own yet. slug -> lesson key or glossary slug. */
export const PRINCIPLE_ALIASES: Record<string, { lesson?: string; term?: string }> = {
  hierarchy: { lesson: 'foundations/visual-hierarchy' },
  'one-primary-action': { lesson: 'foundations/visual-hierarchy' },
  'focal-point': { term: 'focal-point' },
  restraint: { lesson: 'ai-era/ai-default-look' },
  contrast: { term: 'contrast' },
  'color-contrast': { term: 'contrast-ratio' },
  whitespace: { term: 'whitespace' },
  rhythm: { lesson: 'foundations/spacing' },
  alignment: { lesson: 'foundations/grids' },
  grid: { lesson: 'foundations/grids' },
  'type-scale': { term: 'type-scale' },
  readability: { lesson: 'foundations/typography' },
  'data-density': { lesson: 'principles/gestalt' },
  grouping: { term: 'proximity' },
  proximity: { term: 'proximity' },
  similarity: { term: 'similarity' },
  'hicks-law': { term: 'hicks-law' },
  'fitts-law': { term: 'fitts-law' },
  'jakobs-law': { term: 'jakobs-law' },
  'goal-gradient': { lesson: 'principles/laws-of-ux' },
  anchoring: { lesson: 'principles/laws-of-ux' },
  'progressive-disclosure': { term: 'progressive-disclosure' },
  navigation: { lesson: 'platforms/web' },
  consistency: { lesson: 'principles/heuristics' },
  'error-prevention': { lesson: 'interaction/forms' },
  'empty-states': { term: 'empty-state' },
  'loading-states': { term: 'loading-state' },
  'touch-targets': { term: 'touch-target' },
  focus: { term: 'focus-ring' },
  'design-tokens': { term: 'design-tokens' },
  motion: { lesson: 'interaction/feedback' },
  'real-content': { lesson: 'ai-era/ai-default-look' },
  copy: { lesson: 'ai-era/ai-default-look' },
};

export type PrincipleTarget =
  { kind: 'lesson'; key: string; href: string } | { kind: 'term'; slug: string; href: string };

const TERMS = new Set(GLOSSARY.map((t) => t.slug));
const LESSON_KEYS = new Set(Object.values(LESSON_PRINCIPLES));

function lesson(key: string): PrincipleTarget {
  return { kind: 'lesson', key, href: `/learn/${key}` };
}

/** Where a why-point principle slug links. Null when nothing covers it. */
export function resolvePrinciple(raw: string): PrincipleTarget | null {
  const slug = raw
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-');
  const direct = LESSON_PRINCIPLES[slug];
  if (direct) return lesson(direct);
  if (LESSON_KEYS.has(slug)) return lesson(slug);
  const alias = PRINCIPLE_ALIASES[slug];
  if (alias?.lesson) return lesson(alias.lesson);
  if (alias?.term && TERMS.has(alias.term))
    return { kind: 'term', slug: alias.term, href: `/glossary/${alias.term}` };
  if (TERMS.has(slug)) return { kind: 'term', slug, href: `/glossary/${slug}` };
  return null;
}

/** href for a principle slug, falling back to /learn so links never 404. */
export function principleHref(slug: string): string {
  return resolvePrinciple(slug)?.href ?? '/learn';
}
