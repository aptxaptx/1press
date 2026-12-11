/**
 * Taste rules for pasted code (CLAUDE.md sections 5 and 13). Each rule reads CodeFacts and
 * returns marks with specific evidence, a fix and a /learn slug.
 */
import type { Mark, Severity } from '@1press/taste';
import {
  contrastRatio,
  formatRatio,
  hue,
  hueDistance,
  isNeutral,
  requiredRatio,
} from '@1press/taste/color';
import type { CodeFacts } from './parse';
import { hex } from './parse';

export const LEARN_SLUGS = [
  'foundations/visual-hierarchy',
  'foundations/grids',
  'foundations/typography',
  'foundations/color',
  'foundations/spacing',
  'principles/gestalt',
  'principles/laws-of-ux',
  'interaction/states',
  'interaction/feedback',
  'platforms/accessibility',
  'ai-era/ai-default-look',
  'history/swiss-style',
] as const;
export type LearnSlug = (typeof LEARN_SLUGS)[number];

export interface RuleMeta {
  id: string;
  title: string;
  learn: LearnSlug;
}

export const RULES: RuleMeta[] = [
  { id: 'contrast', title: 'Text contrast', learn: 'platforms/accessibility' },
  { id: 'focus', title: 'Visible focus', learn: 'platforms/accessibility' },
  { id: 'ai-default-look', title: 'AI-default look', learn: 'ai-era/ai-default-look' },
  { id: 'emoji-icons', title: 'Emoji as icons', learn: 'ai-era/ai-default-look' },
  { id: 'hype-copy', title: 'Hype copy', learn: 'ai-era/ai-default-look' },
  { id: 'type-scale', title: 'Type scale', learn: 'foundations/typography' },
  { id: 'typefaces', title: 'Typefaces', learn: 'foundations/typography' },
  { id: 'weights', title: 'Font weights', learn: 'foundations/typography' },
  { id: 'color-count', title: 'Accent colors', learn: 'foundations/color' },
  { id: 'effects', title: 'Decorative effects', learn: 'history/swiss-style' },
  { id: 'shadows', title: 'Shadows', learn: 'foundations/visual-hierarchy' },
  { id: 'radius', title: 'Corner radius', learn: 'principles/gestalt' },
  { id: 'spacing-grid', title: 'Spacing grid', learn: 'foundations/spacing' },
  { id: 'eyebrow-labels', title: 'Eyebrow labels', learn: 'foundations/visual-hierarchy' },
  { id: 'touch-targets', title: 'Touch targets', learn: 'principles/laws-of-ux' },
  { id: 'missing-states', title: 'Missing states', learn: 'interaction/states' },
  { id: 'alt-text', title: 'Image alt text', learn: 'platforms/accessibility' },
];

const META: Record<string, RuleMeta> = Object.fromEntries(RULES.map((r) => [r.id, r]));

function mark(
  rule: string,
  severity: Severity,
  title: string,
  detail: string,
  fix: string,
  evidence?: string[],
): Mark {
  const learn = META[rule]?.learn ?? 'foundations/visual-hierarchy';
  const m: Mark = { rule, severity, title, detail, fix, learn };
  if (evidence && evidence.length) m.evidence = evidence.slice(0, 8);
  return m;
}

const uniq = <T>(xs: T[]): T[] => [...new Set(xs)];
const list = (xs: (string | number)[], n = 8): string => {
  const shown = xs.slice(0, n).join(', ');
  return xs.length > n ? `${shown} and ${xs.length - n} more` : shown;
};
const px = (n: number): string => `${Math.round(n * 10) / 10}px`;

/* ------------------------------------------------------------------------------------------ */

export const CODE_HYPE_WORDS = [
  'revolutionary',
  'revolutionize',
  'revolutionise',
  'seamless',
  'seamlessly',
  'supercharge',
  'supercharged',
  'turbocharge',
  'unleash',
  'game-changing',
  'game changer',
  'game-changer',
  'cutting-edge',
  'next-gen',
  'next-generation',
  'blazing',
  'blazingly',
  'lightning-fast',
  'lightning fast',
  'effortless',
  'effortlessly',
  '10x',
  'magic',
  'magical',
  'elevate',
  'empower',
  'world-class',
  'best-in-class',
  'unlock',
  'transform your',
  'the future of',
  'ai-powered',
  'skyrocket',
  'unparalleled',
  'state-of-the-art',
  'limitless',
  'harness the power',
  'next level',
  'synergy',
];

const HYPE_RE = new RegExp(
  `(?<![\\w-])(${CODE_HYPE_WORDS.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\w-])`,
  'gi',
);

export function findHype(text: string): string[] {
  return [...text.matchAll(HYPE_RE)].map((m) => (m[1] ?? '').toLowerCase());
}

/* ------------------------------------------------------------------------------------------ */

function typeScale(f: CodeFacts): Mark[] {
  const sizes = uniq(f.fontSizes.map((s) => Math.round(s * 2) / 2)).sort((a, b) => a - b);
  const out: Mark[] = [];
  const n = sizes.length;
  if (n >= 6) {
    const sev: Severity = n >= 9 ? 'high' : n >= 7 ? 'medium' : 'low';
    out.push(
      mark(
        'type-scale',
        sev,
        `${n} font sizes`,
        `This code uses ${n} distinct font sizes (${list(sizes.map(px), 10)}). The standard is about 4 per screen; more than that flattens the hierarchy.`,
        `Pick 4 sizes on one ratio (for example 14, 16, 20 and 28px) and map every text style to them.`,
        sizes.map(px),
      ),
    );
    return out;
  }
  const close: string[] = [];
  for (let i = 1; i < sizes.length; i++) {
    const a = sizes[i - 1] ?? 0;
    const b = sizes[i] ?? 0;
    if (a > 0 && b / a < 1.08) close.push(`${px(a)} and ${px(b)}`);
  }
  if (close.length) {
    out.push(
      mark(
        'type-scale',
        'low',
        'Font sizes too close together',
        `Sizes ${list(close)} are too close to read as different levels.`,
        'Merge near-duplicate sizes or step them apart by at least 1.2x.',
        close,
      ),
    );
  }
  return out;
}

function typefaces(f: CodeFacts): Mark[] {
  const fams = uniq(f.fontFamilies);
  if (fams.length <= 2) return [];
  const sev: Severity = fams.length >= 4 ? 'high' : 'medium';
  return [
    mark(
      'typefaces',
      sev,
      `${fams.length} typefaces`,
      `This code sets ${fams.length} typefaces (${list(fams)}), not counting code fonts. Two is the limit: one for headlines, one for text.`,
      'Keep one headline face and one body face; drop the rest.',
      fams,
    ),
  ];
}

function weights(f: CodeFacts): Mark[] {
  const ws = uniq(f.fontWeights).sort((a, b) => a - b);
  if (ws.length <= 2) return [];
  const sev: Severity = ws.length >= 5 ? 'high' : ws.length === 4 ? 'medium' : 'low';
  return [
    mark(
      'weights',
      sev,
      `${ws.length} font weights`,
      `Weights ${list(ws)} are in use. The standard is 2: regular for text and one heavier weight for emphasis.`,
      'Use 400 for text and one of 500 or 600 for headings and emphasis; remove the rest.',
      ws.map(String),
    ),
  ];
}

function colorCount(f: CodeFacts): Mark[] {
  const accents = f.colors.filter(
    (c) => !c.semantic && c.color.a >= 0.3 && !isNeutral(c.color, 0.15),
  );
  const clusters: { hue: number; count: number; sample: string }[] = [];
  for (const c of accents) {
    const h = hue(c.color);
    const hit = clusters.find((k) => hueDistance(k.hue, h) < 30);
    if (hit) hit.count++;
    else clusters.push({ hue: h, count: 1, sample: hex(c.color) });
  }
  const out: Mark[] = [];
  if (clusters.length >= 2) {
    const sev: Severity = clusters.length >= 4 ? 'high' : clusters.length === 3 ? 'medium' : 'low';
    const ev = clusters.map((k) => `${k.sample} (hue ${Math.round(k.hue)})`);
    out.push(
      mark(
        'color-count',
        sev,
        `${clusters.length} accent hues`,
        `Found ${clusters.length} separate accent hues: ${list(ev)}. The standard is 1 accent; everything else should be neutral or a status color.`,
        'Keep one accent hue for primary actions and links; turn the others into neutrals or tints of the accent.',
        ev,
      ),
    );
  }
  const distinct = uniq(f.colors.map((c) => hex(c.color)));
  if (distinct.length > 16) {
    out.push(
      mark(
        'color-count',
        'low',
        `${distinct.length} distinct colors`,
        `There are ${distinct.length} distinct color values. Palettes this large are hard to keep consistent.`,
        'Move colors into a small set of tokens (canvas, surface, ink, muted, line, accent) and reference those.',
        distinct.slice(0, 8),
      ),
    );
  }
  return out;
}

function aiDefault(f: CodeFacts): Mark[] {
  const a = f.ai;
  let points = 0;
  if (a.purpleGradient) points += 2;
  if (a.gradientText) points += 2;
  if (a.roundedShadowCards >= 2) points += 1;
  if (a.centeredHero) points += 1;
  if (
    a.defaultFontOnly &&
    a.signals.some((s) => s.startsWith('default') || s.startsWith('no typeface'))
  )
    points += 1;
  if (points < 3) return [];
  const sev: Severity = points >= 4 ? 'high' : 'medium';
  return [
    mark(
      'ai-default-look',
      sev,
      'Looks like the AI default',
      `This has the signals of the generic AI-made page: ${list(a.signals)}. Nothing here says who made it or why.`,
      'Drop the purple gradient and gradient text, choose a real typeface pairing, use one accent color, and let content set the layout instead of a centered hero with card grid.',
      a.signals,
    ),
  ];
}

function emojiIcons(f: CodeFacts): Mark[] {
  const e = uniq(f.emoji);
  if (!f.emoji.length) return [];
  const sev: Severity = f.emoji.length >= 3 ? 'high' : 'medium';
  return [
    mark(
      'emoji-icons',
      sev,
      'Emoji used as icons',
      `Found ${f.emoji.length} emoji in visible text (${e.slice(0, 8).join(' ')}). Emoji render differently on every platform and read as placeholder icons.`,
      'Replace emoji with one icon set (Lucide, Phosphor or Heroicons) at one size and stroke, or remove them.',
      e,
    ),
  ];
}

function hypeCopy(f: CodeFacts): Mark[] {
  const hits: string[] = [];
  const lines: string[] = [];
  for (const t of f.texts) {
    const h = findHype(t);
    if (h.length) {
      hits.push(...h);
      lines.push(t.length > 80 ? `${t.slice(0, 77)}...` : t);
    }
  }
  if (!hits.length) return [];
  const words = uniq(hits);
  const sev: Severity = hits.length >= 3 ? 'high' : 'medium';
  return [
    mark(
      'hype-copy',
      sev,
      'Hype copy',
      `The copy leans on hype words: ${list(words.map((w) => `"${w}"`))}. They promise without saying what the product does.`,
      'Replace each hype phrase with a concrete claim: what it does, for whom, and a number if you have one.',
      uniq(lines),
    ),
  ];
}

function effects(f: CodeFacts): Mark[] {
  const items = uniq(f.effects);
  const grads = f.gradients.length;
  const total = items.length + (grads ? 1 : 0);
  if (total === 0) return [];
  const sev: Severity = total >= 4 ? 'high' : total >= 2 ? 'medium' : 'low';
  const ev = [...(grads ? [`${grads} gradient${grads > 1 ? 's' : ''}`] : []), ...items];
  return [
    mark(
      'effects',
      sev,
      'Decorative effects',
      `Decoration is doing work content should do: ${list(ev, 6)}.`,
      'Remove glows, blurs, pulsing animations and decorative gradients. Use flat surfaces, one accent and a single purposeful motion.',
      ev,
    ),
  ];
}

function shadows(f: CodeFacts): Mark[] {
  const distinct = uniq(f.shadows.map((s) => s.value));
  const heavy = f.shadows.filter((s) => s.blur >= 40);
  const out: Mark[] = [];
  if (heavy.length || distinct.length > 4) {
    const sev: Severity = heavy.length >= 3 ? 'high' : 'medium';
    const detail = heavy.length
      ? `${heavy.length} heavy shadow${heavy.length > 1 ? 's' : ''} with blur ${list(uniq(heavy.map((s) => px(s.blur))))}. Heavy shadows make flat content look like it is floating.`
      : `${distinct.length} different shadow styles. Shadows should come from a small elevation scale.`;
    out.push(
      mark(
        'shadows',
        sev,
        'Heavy or inconsistent shadows',
        detail,
        'Use soft, low shadows only on floating elements (menus, dialogs, toasts); separate cards with a 1px line or surface color instead.',
        distinct.slice(0, 6),
      ),
    );
  } else if (f.shadows.length >= 6) {
    out.push(
      mark(
        'shadows',
        'low',
        'Shadows on everything',
        `${f.shadows.length} elements carry shadows. When everything is raised, nothing is.`,
        'Keep shadows for floating elements and remove them from static cards.',
      ),
    );
  }
  return out;
}

function radius(f: CodeFacts): Mark[] {
  const vals = uniq(f.radii.filter((r) => r > 0 && r < 9999)).sort((a, b) => a - b);
  const hasSharp = f.radii.includes(0);
  const hasPill = f.radii.includes(9999);
  if (vals.length > 3) {
    const sev: Severity = vals.length > 5 ? 'high' : 'medium';
    return [
      mark(
        'radius',
        sev,
        `${vals.length} corner radii`,
        `Corner radii ${list(vals.map(px))}${hasPill ? ' plus pills' : ''} are in use. Similar elements should share one radius.`,
        'Use one radius for controls, one for cards and pills only for the primary action or tags.',
        vals.map(px),
      ),
    ];
  }
  if (hasSharp && hasPill && vals.length >= 2) {
    return [
      mark(
        'radius',
        'low',
        'Sharp and pill corners mixed',
        `Square corners, pills and ${list(vals.map(px))} all appear together, so shapes do not read as one family.`,
        'Pick one corner style for the system and use exceptions only on purpose.',
      ),
    ];
  }
  return [];
}

function spacingGrid(f: CodeFacts): Mark[] {
  const vals = f.spacing.filter((v) => v > 2);
  if (!vals.length) return [];
  const off = vals.filter((v) => Math.abs(v / 4 - Math.round(v / 4)) > 0.01);
  if (!off.length) return [];
  const share = off.length / vals.length;
  const sev: Severity = share > 0.4 ? 'high' : share > 0.2 ? 'medium' : 'low';
  const shown = uniq(off).sort((a, b) => a - b);
  return [
    mark(
      'spacing-grid',
      sev,
      'Spacing off the 4px grid',
      `${off.length} of ${vals.length} spacing values are off the 4px grid (${list(shown.map(px))}).`,
      'Snap margins, paddings and gaps to multiples of 4 (4, 8, 12, 16, 24, 32, 48).',
      shown.map(px),
    ),
  ];
}

function eyebrow(f: CodeFacts): Mark[] {
  if (!f.eyebrows.length) return [];
  const sev: Severity = f.eyebrows.length >= 3 ? 'medium' : 'low';
  return [
    mark(
      'eyebrow-labels',
      sev,
      'Eyebrow labels',
      `${f.eyebrows.length} small uppercase, letter-spaced label${f.eyebrows.length > 1 ? 's sit' : ' sits'} above headings. They add a level of hierarchy that says little.`,
      'Remove the eyebrow and let the heading carry the section, or fold its words into the heading.',
      uniq(f.eyebrows),
    ),
  ];
}

function contrast(f: CodeFacts): Mark[] {
  const fails: { ratio: number; text: string }[] = [];
  const seen = new Set<string>();
  for (const p of f.colorPairs) {
    const ratio = contrastRatio(p.fg, p.bg);
    const need = requiredRatio(p.size, p.weight);
    const key = `${hex(p.fg)}/${hex(p.bg)}/${need}`;
    if (ratio + 1e-9 >= need || seen.has(key)) continue;
    seen.add(key);
    fails.push({
      ratio,
      text: `${hex(p.fg)} on ${hex(p.bg)} is ${formatRatio(ratio)}:1, needs ${need}:1 (${p.where})`,
    });
  }
  if (!fails.length) return [];
  fails.sort((a, b) => a.ratio - b.ratio);
  const worst = fails[0]?.ratio ?? 4.5;
  const sev: Severity = worst < 3 || fails.length >= 3 ? 'high' : 'medium';
  return [
    mark(
      'contrast',
      sev,
      'Low text contrast',
      `${fails.length} text color pair${fails.length > 1 ? 's fail' : ' fails'} WCAG AA. Worst: ${fails[0]?.text ?? ''}.`,
      'Darken the text (or lighten the background) until body text reaches 4.5:1 and large text 3:1. The contrast tool finds the nearest passing color.',
      fails.map((x) => x.text),
    ),
  ];
}

function touchTargets(f: CodeFacts): Mark[] {
  if (!f.smallTargets.length) return [];
  return [
    mark(
      'touch-targets',
      f.smallTargets.length >= 3 ? 'high' : 'medium',
      'Small touch targets',
      `${f.smallTargets.length} interactive element${f.smallTargets.length > 1 ? 's are' : ' is'} under 44px tall: ${list(uniq(f.smallTargets), 4)}.`,
      'Give buttons, links and inputs at least 44px of hit area (min-height or padding); icons can stay small inside.',
      uniq(f.smallTargets),
    ),
  ];
}

function focus(f: CodeFacts): Mark[] {
  if (!f.focus.removed || f.focus.replaced) return [];
  return [
    mark(
      'focus',
      'high',
      'Focus outline removed',
      `The focus outline is removed (${list(uniq(f.focus.evidence), 3)}) and no :focus-visible style replaces it. Keyboard users cannot see where they are.`,
      'Remove outline: none, or add a :focus-visible style with a 2px accent outline or ring and an offset.',
      uniq(f.focus.evidence),
    ),
  ];
}

function missingStates(f: CodeFacts): Mark[] {
  const s = f.states;
  const missing: string[] = [];
  const interactive = s.buttons + s.inputs;
  if (interactive > 0) {
    if (s.hover === 0) missing.push('hover');
    if (s.focus === 0 && !f.focus.removed) missing.push('focus');
    if (s.disabled === 0 && (s.forms > 0 || s.inputs > 0)) missing.push('disabled');
  }
  if ((s.forms > 0 || s.inputs > 0) && !s.errorState) missing.push('error');
  if (s.lists > 0 && !s.emptyState && f.kind !== 'css') missing.push('empty');
  if (!missing.length) return [];
  const sev: Severity = missing.length >= 3 ? 'medium' : 'low';
  return [
    mark(
      'missing-states',
      sev,
      'Missing states',
      `No ${list(missing)} state${missing.length > 1 ? 's' : ''} found for ${interactive} interactive element${interactive === 1 ? '' : 's'}${s.lists ? ` and ${s.lists} list${s.lists > 1 ? 's' : ''}` : ''}.`,
      `Design every state: ${missing.map((m) => STATE_FIX[m] ?? m).join('; ')}.`,
      missing,
    ),
  ];
}

const STATE_FIX: Record<string, string> = {
  hover: 'hover changes surface or color slightly',
  focus: 'focus-visible shows a clear ring',
  disabled: 'disabled lowers contrast and blocks pointer events',
  error: 'errors show a message next to the field',
  empty: 'empty lists explain what goes there and offer the next action',
};

function altText(f: CodeFacts): Mark[] {
  if (!f.imagesWithoutAlt) return [];
  return [
    mark(
      'alt-text',
      f.imagesWithoutAlt >= 3 ? 'high' : 'medium',
      'Images without alt text',
      `${f.imagesWithoutAlt} of ${f.images} image${f.images > 1 ? 's' : ''} ${f.imagesWithoutAlt > 1 ? 'have' : 'has'} no alt attribute, so screen readers announce the file name or nothing.`,
      'Add alt text that says what the image shows, or alt="" for purely decorative images.',
    ),
  ];
}

const RULE_FNS: Record<string, (f: CodeFacts) => Mark[]> = {
  contrast,
  focus,
  'ai-default-look': aiDefault,
  'emoji-icons': emojiIcons,
  'hype-copy': hypeCopy,
  'type-scale': typeScale,
  typefaces,
  weights,
  'color-count': colorCount,
  effects,
  shadows,
  radius,
  'spacing-grid': spacingGrid,
  'eyebrow-labels': eyebrow,
  'touch-targets': touchTargets,
  'missing-states': missingStates,
  'alt-text': altText,
};

/** Run every code rule. A rule that throws is skipped, never fatal. */
export function runCodeRules(facts: CodeFacts): Mark[] {
  const out: Mark[] = [];
  for (const r of RULES) {
    const fn = RULE_FNS[r.id];
    if (!fn) continue;
    try {
      out.push(...fn(facts));
    } catch {
      // A broken rule should not break the checker.
    }
  }
  return out;
}
