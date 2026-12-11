/**
 * Copy prompt and token generators for patterns (CLAUDE.md sections 10, 14 and 22).
 * Every output names its source and links back to 1press. Pure and browser-safe.
 */

export const SITE_URL = 'https://1press.com';

export interface PatternTokens {
  colors: Record<string, string>;
  fonts: { heading: string; body: string; mono?: string };
  typeScale: number[];
  spacing: number[];
  radius: number[];
  shadow?: string;
}

export interface PromptInput {
  slug: string;
  title: string;
  appName: string;
  screenType: string;
  tokens: PatternTokens;
  why: { title: string; body: string }[];
  /** Ordered structure of the screen, top to bottom. */
  structure: string[];
  /** Creator handle when a creator published or claimed the pattern. */
  creator?: string | null;
}

export const PROMPT_TOOLS = ['claude-code', 'cursor', 'lovable', 'v0', 'bolt'] as const;
export type PromptTool = (typeof PROMPT_TOOLS)[number];

export const PROMPT_TOOL_LABELS: Record<PromptTool, string> = {
  'claude-code': 'Claude Code',
  cursor: 'Cursor',
  lovable: 'Lovable',
  v0: 'v0',
  bolt: 'Bolt',
};

export const patternUrl = (slug: string) => `${SITE_URL}/p/${slug}`;

type CreditInput = Pick<PromptInput, 'slug' | 'title' | 'appName' | 'creator'>;

/** One line that names the source and links back, used in every output. */
export function creditLine(i: CreditInput): string {
  const by = i.creator ? ` by @${i.creator}` : '';
  return `Pattern "${i.title}" from ${i.appName}${by}, curated on 1press: ${patternUrl(i.slug)}`;
}

/** Stable CSS custom property names for pattern tokens. */
function tokenEntries(t: PatternTokens): [string, string][] {
  const out: [string, string][] = [];
  for (const [k, v] of Object.entries(t.colors)) out.push([`--${cssName(k)}`, v]);
  out.push(['--font-heading', t.fonts.heading], ['--font-body', t.fonts.body]);
  if (t.fonts.mono) out.push(['--font-mono', t.fonts.mono]);
  t.typeScale.forEach((s, i) => out.push([`--text-${i + 1}`, `${s}px`]));
  t.spacing.forEach((s, i) => out.push([`--space-${i + 1}`, `${s}px`]));
  t.radius.forEach((r, i) => out.push([`--radius-${i + 1}`, `${r}px`]));
  if (t.shadow) out.push(['--shadow', t.shadow]);
  return out;
}

function cssName(k: string): string {
  return (
    k
      .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
      .replace(/[^a-zA-Z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'color'
  );
}

/** CSS variables with the credit as a leading comment. */
export function tokensToCss(t: PatternTokens, credit: CreditInput): string {
  const body = tokenEntries(t)
    .map(([k, v]) => `  ${k}: ${v};`)
    .join('\n');
  return `/* ${creditLine(credit).replace(/\*\//g, '* /')} */\n:root {\n${body}\n}\n`;
}

/** Tokens as JSON with a `$credit` block naming the source and link. */
export function tokensToJson(t: PatternTokens, credit: CreditInput): string {
  const doc = {
    $credit: {
      text: creditLine(credit),
      source: credit.appName,
      url: patternUrl(credit.slug),
      ...(credit.creator ? { creator: `@${credit.creator}` } : {}),
    },
    color: t.colors,
    font: t.fonts,
    typeScale: t.typeScale,
    spacing: t.spacing,
    radius: t.radius,
    ...(t.shadow ? { shadow: t.shadow } : {}),
  };
  return JSON.stringify(doc, null, 2) + '\n';
}

/** "pricing" -> "pricing page", "sign-in" -> "sign in page"; types naming a part stay as they are. */
export function screenNoun(type: string): string {
  const words = type.replace(/-/g, ' ');
  return /\b(page|screen|modal|dialog|flow|panel|sheet|card|form)$/.test(words)
    ? words
    : `${words} page`;
}

const RULES_LINE =
  'Rules: one primary action, about 4 type sizes, 2 weights, 1 accent, a 4px spacing grid, 4.5:1 text contrast, 44px targets, visible focus. No emoji icons, no decorative gradients, no hype copy.';

/** The tool-neutral Copy prompt. */
export function buildPrompt(i: PromptInput): string {
  const css = tokenEntries(i.tokens)
    .map(([k, v]) => `  ${k}: ${v};`)
    .join('\n');
  return [
    `Build a ${screenNoun(i.screenType)} in the spirit of ${i.appName}'s, adapted to my product's content. Do not copy their logo, name or copy.`,
    '',
    'Structure, top to bottom:',
    ...i.structure.map((s, n) => `${n + 1}. ${s}`),
    '',
    'Why it works (keep these qualities):',
    ...i.why.map((w) => `- ${w.title}: ${w.body}`),
    '',
    'Design tokens:',
    '```css',
    `:root {\n${css}\n}`,
    '```',
    '',
    RULES_LINE,
    '',
    creditLine(i),
  ].join('\n');
}

const TOOL_PREFIX: Record<PromptTool, string> = {
  'claude-code':
    'Work in this repo. Reuse its components and styling approach, add the tokens to the project stylesheet, then build the screen. Run the app and check it at 390 and 1440px.',
  cursor:
    'Edit the current project. Add the tokens to the global stylesheet and build the screen as a new route with the existing components.',
  lovable:
    'Add this screen to my Lovable app. Keep my existing pages and data, and apply these tokens app-wide.',
  v0: 'Generate a React component for this screen with shadcn/ui primitives, themed with these tokens.',
  bolt: 'Add this screen to my Bolt project as a new page, with these tokens in the global CSS.',
};

/** One prompt per AI tool: a short tool-specific instruction, then the shared prompt. */
export function buildVariants(i: PromptInput): Record<PromptTool, string> {
  const base = buildPrompt(i);
  return Object.fromEntries(PROMPT_TOOLS.map((t) => [t, `${TOOL_PREFIX[t]}\n\n${base}`])) as Record<
    PromptTool,
    string
  >;
}
