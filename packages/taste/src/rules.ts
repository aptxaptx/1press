/**
 * Taste rules v1 (CLAUDE.md sections 5 and 13): the one rule registry every checker shares.
 * Each rule names the taste-standard line it enforces and the lesson that explains it.
 * `scoreSample` scores a rendered page sample; the code checker (packages/tools) reports
 * against the same ids.
 */
import { RULE_WEIGHTS, scorePage } from './press/score';
import type { Mark, PageSample, TasteResult } from './sample';

/** Lessons that exist under /learn (packages/tools/content/lessons). */
export const RULE_LESSONS = [
  'foundations/visual-hierarchy',
  'foundations/typography',
  'foundations/color',
  'foundations/spacing',
  'foundations/grids',
  'principles/laws-of-ux',
  'principles/gestalt',
  'interaction/states',
  'platforms/accessibility',
  'ai-era/ai-default-look',
  'history/swiss-style',
] as const;
export type RuleLesson = (typeof RULE_LESSONS)[number];

export interface TasteRule {
  /** Canonical kebab-case id, shared by page and code checkers. */
  id: string;
  title: string;
  /** The line of the taste standard (/standard) this rule enforces. */
  standard: string;
  learn: RuleLesson;
  /** Weight in the page score (accessibility and hierarchy weigh most). */
  weight: number;
  /** Id used by the page engine, where it differs. */
  engineId?: string;
}

const ONE_ACTION = 'One primary action per screen; clear hierarchy through size and contrast.';
const RESTRAINT = 'Restraint: about 4 type sizes, 2 weights, 1 accent, a 4px spacing grid.';
const REAL = 'Real content: no hype copy, decorative gradients or emoji icons.';
const ACCESSIBLE = 'Accessible: 4.5:1 text contrast, 44px targets, visible focus.';

const R = (
  id: string,
  title: string,
  standard: string,
  learn: RuleLesson,
  engineId?: string,
): Omit<TasteRule, 'weight'> =>
  engineId ? { id, title, standard, learn, engineId } : { id, title, standard, learn };

const DEFS = [
  R('contrast', 'Text contrast', ACCESSIBLE, 'platforms/accessibility'),
  R('hierarchy', 'Hierarchy', ONE_ACTION, 'foundations/visual-hierarchy'),
  R('touch-targets', 'Touch targets', ACCESSIBLE, 'principles/laws-of-ux', 'targets'),
  R('focus', 'Visible focus', ACCESSIBLE, 'platforms/accessibility'),
  R(
    'primary-actions',
    'One primary action',
    ONE_ACTION,
    'foundations/visual-hierarchy',
    'primaryActions',
  ),
  R('type-scale', 'Type scale', RESTRAINT, 'foundations/typography', 'typeScale'),
  R('color-count', 'Accent colors', RESTRAINT, 'foundations/color', 'colors'),
  R('typefaces', 'Typefaces', RESTRAINT, 'foundations/typography'),
  R('weights', 'Font weights', RESTRAINT, 'foundations/typography'),
  R('spacing-grid', 'Spacing grid', RESTRAINT, 'foundations/spacing', 'spacing'),
  R('alignment', 'Alignment', RESTRAINT, 'foundations/grids'),
  R('hype-copy', 'Hype copy', REAL, 'ai-era/ai-default-look', 'hype'),
  R('emoji-icons', 'Emoji as icons', REAL, 'ai-era/ai-default-look', 'emoji'),
  R('ai-default-look', 'AI-default look', REAL, 'ai-era/ai-default-look', 'aiDefault'),
  R('effects', 'Decorative effects', REAL, 'history/swiss-style'),
  R('radius', 'Corner radius', RESTRAINT, 'principles/gestalt'),
  R('shadows', 'Shadows', RESTRAINT, 'foundations/visual-hierarchy'),
  R('eyebrow-labels', 'Eyebrow labels', REAL, 'foundations/visual-hierarchy', 'eyebrow'),
];

export const TASTE_RULES: readonly TasteRule[] = DEFS.map((d) => ({
  ...d,
  weight: RULE_WEIGHTS[d.engineId ?? d.id] ?? 1,
}));

/** Code-only rules (the pasted-code checker), sharing the same registry shape. */
export const CODE_ONLY_RULES: readonly TasteRule[] = [
  {
    ...R(
      'missing-states',
      'Missing states',
      'Interfaces show loading, empty and error states.',
      'interaction/states',
    ),
    weight: 1,
  },
  { ...R('alt-text', 'Image alt text', ACCESSIBLE, 'platforms/accessibility'), weight: 1 },
];

const BY_ID = new Map<string, TasteRule>();
for (const r of [...TASTE_RULES, ...CODE_ONLY_RULES]) {
  BY_ID.set(r.id, r);
  if (r.engineId) BY_ID.set(r.engineId, r);
}

/** Look a rule up by canonical id or engine id. */
export function tasteRule(id: string): TasteRule | undefined {
  return BY_ID.get(id);
}

function normalize(mark: Mark): Mark {
  const rule = BY_ID.get(mark.rule);
  return rule ? { ...mark, rule: rule.id, learn: rule.learn } : mark;
}

/**
 * Score a rendered page sample against the taste standard: 0 to 100, marks sorted by severity
 * with canonical rule ids and /learn slugs, and per-rule sub-scores keyed by canonical id.
 */
export function scoreSample(sample: PageSample): TasteResult {
  const r = scorePage(sample);
  const rules: Record<string, number> = {};
  for (const [k, v] of Object.entries(r.rules)) rules[BY_ID.get(k)?.id ?? k] = v;
  return { score: r.score, marks: r.marks.map(normalize), rules };
}
