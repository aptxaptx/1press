import * as taste from '@1press/taste';
import type { Mark, PageSample, TasteResult } from '@1press/taste';
import {
  composite,
  contrastRatio,
  isNeutral,
  parseColor,
  requiredRatio,
  toHex,
} from '@1press/taste/color';

/**
 * Score stage (section 21 step 5). Uses `scoreSample` from @1press/taste once main lands the
 * taste rules (P1-12); until then an interim scorer covers the baseline rules that need no
 * judgement: type sizes, weights, accent count, contrast, touch targets, emoji and hype copy.
 */
type Scorer = (sample: PageSample) => TasteResult;

export function scorePage(sample: PageSample): TasteResult {
  const external = (taste as unknown as { scoreSample?: Scorer }).scoreSample;
  return external ? external(sample) : interimScore(sample);
}

/** Screens under this score stay reference only and are never featured (section 21). */
export const FEATURE_MIN_SCORE = 70;

const HYPE = [
  'revolutionary',
  'game-changing',
  'game changer',
  'supercharge',
  'unleash',
  'blazing',
  'cutting-edge',
  'next-level',
  'world-class',
  'seamless',
  'synergy',
  'disrupt',
  '10x',
];
const EMOJI = /\p{Extended_Pictographic}/u;

function ruleScore(bad: number, tolerance: number): number {
  return Math.max(0, 1 - bad / tolerance);
}

export function interimScore(sample: PageSample): TasteResult {
  const els = sample.elements;
  const textEls = els.filter((e) => e.text.length > 0);
  const marks: Mark[] = [];
  const rules: Record<string, number> = {};

  // Type sizes: about 4, more than 6 distinct is noisy.
  const sizes = new Set(textEls.map((e) => Math.round(e.fontSize)));
  rules['type-scale'] = sizes.size <= 6 ? 1 : ruleScore(sizes.size - 6, 6);
  if (sizes.size > 6)
    marks.push({
      rule: 'type-scale',
      severity: sizes.size > 9 ? 'high' : 'medium',
      title: `${sizes.size} font sizes`,
      detail: 'The standard allows about 4 type sizes.',
      fix: 'Collapse sizes onto a modular scale of 4 to 6 steps.',
      learn: 'foundations/typography',
      evidence: [...sizes].sort((a, b) => a - b).map(String),
    });

  // Weights: 2 for body, plus the headline face.
  const weights = new Set(textEls.map((e) => e.fontWeight));
  rules['weights'] = weights.size <= 3 ? 1 : ruleScore(weights.size - 3, 3);
  if (weights.size > 3)
    marks.push({
      rule: 'weights',
      severity: 'low',
      title: `${weights.size} font weights`,
      detail: 'Two weights carry hierarchy; more blur it.',
      fix: 'Use regular and one emphasis weight.',
      learn: 'foundations/typography',
    });

  // Accent hues on interactive elements.
  const accents = new Set<string>();
  for (const e of els) {
    if (!e.interactive) continue;
    for (const c of [e.backgroundColor, e.color]) {
      const p = parseColor(c);
      if (p && p.a > 0.5 && !isNeutral(p, 0.2)) accents.add(toHex(p).slice(0, 5));
    }
  }
  rules['accent'] = accents.size <= 2 ? 1 : ruleScore(accents.size - 2, 4);
  if (accents.size > 2)
    marks.push({
      rule: 'accent',
      severity: 'medium',
      title: `${accents.size} accent colors on actions`,
      detail: 'One accent makes the primary action obvious.',
      fix: 'Pick one accent for actions and links.',
      learn: 'foundations/color',
    });

  // Contrast.
  let lowContrast = 0;
  for (const e of textEls) {
    const fg = parseColor(e.color);
    const bg = parseColor(e.effectiveBackground);
    if (!fg || !bg) continue;
    const ratio = contrastRatio(composite(fg, bg), bg);
    if (ratio < requiredRatio(e.fontSize, e.fontWeight)) lowContrast++;
  }
  const contrastShare = textEls.length ? lowContrast / textEls.length : 0;
  rules['contrast'] = ruleScore(contrastShare, 0.2);
  if (lowContrast > 0)
    marks.push({
      rule: 'contrast',
      severity: contrastShare > 0.1 ? 'high' : 'medium',
      title: `${lowContrast} text elements under AA contrast`,
      detail: 'Text needs 4.5:1 (3:1 for large text).',
      fix: 'Darken muted text or lighten its background.',
      learn: 'foundations/color',
    });

  // Touch targets on small viewports.
  if (sample.viewport.width <= 500) {
    const small = els.filter(
      (e) => e.interactive && e.box.w > 0 && (e.box.h < 44 || e.box.w < 44) && e.box.h < 32,
    ).length;
    const total = els.filter((e) => e.interactive).length || 1;
    rules['targets'] = ruleScore(small / total, 0.5);
    if (small > 0)
      marks.push({
        rule: 'targets',
        severity: small / total > 0.3 ? 'medium' : 'low',
        title: `${small} small touch targets`,
        detail: 'Targets should be 44px.',
        fix: 'Add padding so taps land.',
        learn: 'interaction/touch-targets',
      });
  }

  // Emoji used as icons.
  const emojiEls = textEls.filter((e) => e.text.length <= 3 && EMOJI.test(e.text)).length;
  rules['emoji'] = ruleScore(emojiEls, 4);
  if (emojiEls > 0)
    marks.push({
      rule: 'emoji',
      severity: 'medium',
      title: 'Emoji used as icons',
      detail: 'Emoji icons read as a template.',
      fix: 'Use one icon set at one size and stroke.',
      learn: 'foundations/iconography',
    });

  // Hype copy.
  const lower = sample.text.toLowerCase();
  const hype = HYPE.filter((w) => lower.includes(w));
  rules['copy'] = ruleScore(hype.length, 4);
  if (hype.length > 0)
    marks.push({
      rule: 'copy',
      severity: 'low',
      title: 'Hype words in copy',
      detail: 'Plain words build trust.',
      fix: 'Say what the product does.',
      learn: 'foundations/copy',
      evidence: hype,
    });

  const values = Object.values(rules);
  const score = Math.round((values.reduce((a, b) => a + b, 0) / Math.max(values.length, 1)) * 100);
  return { score, marks, rules };
}
