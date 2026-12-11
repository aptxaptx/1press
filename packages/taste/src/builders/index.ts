/**
 * Copy prompt variants tuned for app builders: Lovable, v0, Bolt and Replit (P7-09).
 *
 * Each variant is shaped by that builder's own prompting guidance, not only a different
 * first line: where tokens go, which component library it builds with, how to scope the
 * change so it does not rewrite the app, whether to plan first, and how to use an attached
 * screenshot. Every variant ends with the 1press credit line. Pure and deterministic.
 *
 * Sources, checked 2026-12-11:
 * - Lovable: https://docs.lovable.dev/prompting/prompting-one
 *   https://docs.lovable.dev/prompting/prompting-library
 *   https://docs.lovable.dev/features/knowledge
 *   https://docs.lovable.dev/features/projects/chat
 * - v0: https://v0.app/docs/text-prompting
 *   https://v0.app/docs/design-systems-2
 *   https://v0.app/docs/screenshots
 *   https://v0.app/docs/instructions
 * - Bolt: https://support.bolt.new/best-practices/prompting-effectively
 *   https://support.bolt.new/prompting/plan-mode
 *   https://support.bolt.new/design-system/best-practices
 * - Replit: https://docs.replit.com/tutorials/effective-prompting
 *   https://docs.replit.com/learn/build-with-agent
 *   https://docs.replit.com/features/agent/plan-mode
 *   https://docs.replit.com/chat/use-a-design-system
 *   https://docs.replit.com/chat/upload-and-use-files
 */
import { creditLine, screenNoun, tokensToCss, type PromptInput } from '../prompt';

export const BUILDER_TOOLS = ['lovable', 'v0', 'bolt', 'replit'] as const;
export type BuilderTool = (typeof BUILDER_TOOLS)[number];

export const BUILDER_TOOL_LABELS: Record<BuilderTool, string> = {
  lovable: 'Lovable',
  v0: 'v0',
  bolt: 'Bolt',
  replit: 'Replit',
};

const RULES =
  'Rules: one primary action, about 4 type sizes, 2 weights, 1 accent, a 4px spacing grid, 4.5:1 text contrast, 44px targets, visible focus. No emoji icons, no decorative gradients, no hype copy.';

/** Replit asks for positive phrasing: say what you want rather than what to avoid. */
const RULES_POSITIVE =
  'Rules: one primary action, about 4 type sizes, 2 weights, 1 accent, a 4px spacing grid, 4.5:1 text contrast, 44px targets, visible focus, icons from one line set, flat surfaces and plain, specific copy.';

const numbered = (items: string[]) => items.map((s, n) => `${n + 1}. ${s}`);
const whyLines = (i: PromptInput) => i.why.map((w) => `- ${w.title}: ${w.body}`);
const cssBlock = (i: PromptInput) => ['```css', tokensToCss(i.tokens, i).trimEnd(), '```'];

/** shadcn/ui theme variables that a pattern color key most likely fills, for v0. */
const SHADCN_ROLES: [RegExp, string][] = [
  [/canvas|background|^bg/i, '--background'],
  [/surface|card|panel/i, '--card'],
  [/muted/i, '--muted-foreground'],
  [/ink|text|foreground/i, '--foreground'],
  [/accent|primary|brand/i, '--primary'],
  [/line|border|divider/i, '--border'],
];

function shadcnMap(i: PromptInput): string[] {
  const used = new Set<string>();
  const out: string[] = [];
  for (const [key, value] of Object.entries(i.tokens.colors)) {
    const role = SHADCN_ROLES.find(([re]) => re.test(key))?.[1];
    if (!role || used.has(role)) continue;
    used.add(role);
    out.push(`${role}: ${value} (${key})`);
  }
  if (i.tokens.radius[0] !== undefined) out.push(`--radius: ${i.tokens.radius[0]}px`);
  return out;
}

function lovable(i: PromptInput, noun: string): string {
  return [
    `Add a ${noun} to my app in the spirit of ${i.appName}'s, adapted to my product's content. Do not copy their logo, name or copy.`,
    '',
    'Scope: build only this screen, as a new page with its own route. Leave every existing page, component and data source unchanged. If anything is unclear, ask me before you build.',
    '',
    'Theme: add the tokens below as CSS variables in src/index.css and map them in tailwind.config.ts, so Tailwind classes and the shadcn/ui components use them. No hard-coded colors or sizes in components.',
    '',
    `Look: calm and precise, with clear typographic hierarchy, like ${i.appName}. Use real copy for my product, not placeholder text.`,
    '',
    'Sections, top to bottom (build them in this order):',
    ...numbered(i.structure),
    '',
    'Why it works (keep these qualities):',
    ...whyLines(i),
    '',
    'Tokens:',
    ...cssBlock(i),
    '',
    RULES,
    'If I attached a screenshot of the pattern, match its layout and spacing only.',
    '',
    creditLine(i),
  ].join('\n');
}

function v0(i: PromptInput, noun: string): string {
  const map = shadcnMap(i);
  return [
    `Build a ${noun} in the spirit of ${i.appName}'s, adapted to my product's content. Do not copy their logo, name or copy.`,
    '',
    'Stack: Next.js App Router, Tailwind CSS and shadcn/ui. Use only shadcn/ui components that exist; if you need one that does not, say so instead of inventing it.',
    '',
    'Theme: put the tokens below in app/globals.css as CSS variables and use them through Tailwind classes. No hex values in components.',
    ...(map.length
      ? ['Set the shadcn theme variables from them:', ...map.map((m) => `- ${m}`)]
      : []),
    '',
    'Layout, top to bottom (mobile first, then 768 and 1440px):',
    ...numbered(i.structure),
    '',
    'Why it works (keep these qualities):',
    ...whyLines(i),
    '',
    'Tokens:',
    ...cssBlock(i),
    '',
    'States: include loading, empty and error states, and keyboard focus for every control.',
    RULES,
    'If I attached a screenshot, follow its layout and colors; the behavior is described above.',
    '',
    creditLine(i),
  ].join('\n');
}

function bolt(i: PromptInput, noun: string): string {
  return [
    `Add one page to this project: a ${noun} in the spirit of ${i.appName}'s, adapted to my product's content. Do not copy their logo, name or copy.`,
    '',
    'Scope: change only the new page, its route and the global CSS. Do not change other pages, shared components, data or config.',
    'First list the files you will add or change, then build the sections one at a time in the order below.',
    '',
    "Theme: add the tokens below as CSS variables in the global stylesheet (src/index.css). If the project uses Tailwind, extend the Tailwind theme to point at these variables. Reuse the project's existing components by name (its Button, Card, Input) and restyle them only through the variables.",
    '',
    'Sections, top to bottom:',
    ...numbered(i.structure),
    '',
    'Why it works (keep these qualities):',
    ...whyLines(i),
    '',
    'Tokens:',
    ...cssBlock(i),
    '',
    RULES,
    'If I attached a screenshot, use it for layout and spacing only.',
    '',
    creditLine(i),
  ].join('\n');
}

function replit(i: PromptInput, noun: string): string {
  return [
    `Add a ${noun} to this app in the spirit of ${i.appName}'s. Use my product's name, logo and copy throughout.`,
    '',
    'Plan first: reply with a short plan (the files you will add or change, and how you will check the result) and wait for my approval before changing files.',
    '',
    'Scope: add the screen as a new page and route. Keep every existing feature, page and data flow working as it is now.',
    '',
    "Theme: put the tokens below in the app's global stylesheet as CSS variables. If the app uses Tailwind, reference them from the Tailwind theme. Components read colors, type, spacing and radius from these variables.",
    '',
    'Sections, top to bottom:',
    ...numbered(i.structure),
    '',
    'Why it works (keep these qualities):',
    ...whyLines(i),
    '',
    'Tokens:',
    ...cssBlock(i),
    '',
    RULES_POSITIVE,
    'If I attached a screenshot, it shows the layout and spacing to follow, filled with my content.',
    '',
    'When done: check the page at 390 and 1440px wide, tab through it with the keyboard, and confirm the other pages still work.',
    '',
    creditLine(i),
  ].join('\n');
}

const BUILDERS: Record<BuilderTool, (i: PromptInput, noun: string) => string> = {
  lovable,
  v0,
  bolt,
  replit,
};

/** One tuned Copy prompt per app builder, each ending with the credit line. */
export function builderVariants(i: PromptInput): Record<BuilderTool, string> {
  const noun = screenNoun(i.screenType);
  return Object.fromEntries(BUILDER_TOOLS.map((t) => [t, BUILDERS[t](i, noun)])) as Record<
    BuilderTool,
    string
  >;
}
