/**
 * Local stand-in for the pattern prompt generators (P1-13, owned by main). Same inputs and
 * outputs as the planned package API so the seed can switch with one import change.
 * Every output names the source and links back to 1press (section 14, 22).
 */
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
}

export const PROMPT_TOOLS = ['claude-code', 'cursor', 'lovable', 'v0', 'bolt'] as const;
export type PromptTool = (typeof PROMPT_TOOLS)[number];

export function creditLine(i: Pick<PromptInput, 'slug' | 'title' | 'appName'>): string {
  return `Pattern "${i.title}" from ${i.appName}, curated on 1press: https://1press.com/p/${i.slug}`;
}

function tokenBlock(t: PatternTokens): string {
  const colors = Object.entries(t.colors)
    .map(([k, v]) => `  --${k}: ${v};`)
    .join('\n');
  return [
    ':root {',
    colors,
    `  --font-heading: ${t.fonts.heading};`,
    `  --font-body: ${t.fonts.body};`,
    ...(t.fonts.mono ? [`  --font-mono: ${t.fonts.mono};`] : []),
    ...t.typeScale.map((s, i) => `  --text-${i + 1}: ${s}px;`),
    ...t.spacing.map((s, i) => `  --space-${i + 1}: ${s}px;`),
    ...t.radius.map((r, i) => `  --radius-${i + 1}: ${r}px;`),
    ...(t.shadow ? [`  --shadow: ${t.shadow};`] : []),
    '}',
  ].join('\n');
}

/** "pricing" -> "pricing page", "sign-in" -> "sign in page"; types naming a part stay as they are. */
export function screenNoun(type: string): string {
  const words = type.replace(/-/g, ' ');
  return /\b(page|screen|modal|dialog|flow|panel|sheet|card|form)$/.test(words)
    ? words
    : `${words} page`;
}

export function buildPrompt(i: PromptInput): string {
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
    tokenBlock(i.tokens),
    '```',
    '',
    'Rules: one primary action, about 4 type sizes, 2 weights, 1 accent, a 4px spacing grid, 4.5:1 text contrast, 44px targets, visible focus. No emoji icons, no decorative gradients, no hype copy.',
    '',
    creditLine(i),
  ].join('\n');
}

const TOOL_PREFIX: Record<PromptTool, string> = {
  'claude-code':
    'Use the existing components and styling approach in this repo. Put the tokens in the project stylesheet, then build the page.',
  cursor:
    'Edit the current project. Add the tokens to the global stylesheet and build the screen as a new route using existing components.',
  lovable:
    'Create this screen in my Lovable app. Keep my existing pages and data; apply these tokens app-wide.',
  v0: 'Generate a React component for this screen with shadcn/ui primitives, themed with these tokens.',
  bolt: 'Add this screen to my Bolt project as a new page, using these tokens in the global CSS.',
};

export function buildVariants(i: PromptInput): Record<PromptTool, string> {
  const base = buildPrompt(i);
  return Object.fromEntries(PROMPT_TOOLS.map((t) => [t, `${TOOL_PREFIX[t]}\n\n${base}`])) as Record<
    PromptTool,
    string
  >;
}
