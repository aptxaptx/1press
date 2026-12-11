/**
 * The 1press design glossary (CLAUDE.md sections 17 and 25). Each term gets a page at
 * /glossary/[slug] and is linked inline, once per page, wherever it appears in lessons,
 * pattern why points and hub intros.
 */

export interface GlossaryTerm {
  slug: string;
  term: string;
  /** Other spellings and forms that should link to this term. */
  aliases: string[];
  /** One sentence, used in tooltips and meta descriptions. */
  short: string;
  /** Two to four plain sentences for the term page. */
  body: string;
  related: string[];
  /** Lesson key (track/slug) that teaches this term, if any. */
  lesson?: string;
  /**
   * When false, the bare term is too common to auto-link (e.g. "leading", "tracking") and only
   * the aliases are matched. Defaults to true.
   */
  matchTerm?: boolean;
}

export const GLOSSARY: GlossaryTerm[] = [
  {
    slug: 'hierarchy',
    term: 'Hierarchy',
    aliases: ['visual hierarchy'],
    short: 'The order in which a reader notices the parts of a screen.',
    body: 'Hierarchy decides what is seen first, second and last. It is built from size, weight, color, contrast and position. A screen with clear hierarchy has one obvious starting point and a calm path from there.',
    related: ['focal-point', 'contrast', 'type-scale'],
    lesson: 'foundations/visual-hierarchy',
  },
  {
    slug: 'contrast',
    term: 'Contrast',
    aliases: [],
    short: 'The difference between two elements in size, weight, color or lightness.',
    body: 'Contrast is how the eye tells things apart. Strong contrast pulls attention; weak contrast pushes an element into the background. Use it on purpose, and save the strongest contrast for the most important thing.',
    related: ['hierarchy', 'contrast-ratio', 'focal-point'],
    lesson: 'foundations/visual-hierarchy',
  },
  {
    slug: 'focal-point',
    term: 'Focal point',
    aliases: ['focal points'],
    short: 'The single element a screen is designed to be seen first.',
    body: 'A focal point is where the eye lands. Most good screens have exactly one, usually the main heading or the primary action. Two competing focal points make a screen feel noisy.',
    related: ['hierarchy', 'contrast'],
    lesson: 'foundations/visual-hierarchy',
  },
  {
    slug: 'whitespace',
    term: 'Whitespace',
    aliases: ['white space', 'negative space'],
    short: 'The empty space between and around elements.',
    body: 'Whitespace is not wasted space. It groups related items, separates unrelated ones and gives the important parts room. Adding space is often a better fix than adding a border or a background.',
    related: ['proximity', 'grid'],
    lesson: 'foundations/spacing',
  },
  {
    slug: 'grid',
    term: 'Grid',
    aliases: ['layout grid', 'column grid'],
    short: 'A set of columns and rows that elements align to.',
    body: 'A grid gives a layout a shared structure, so edges line up and widths repeat. Web layouts often use 12 columns at desktop and 4 on phones. The grid is a tool for consistency, not a cage.',
    related: ['gutter', 'baseline-grid', 'whitespace'],
    lesson: 'foundations/grids',
  },
  {
    slug: 'gutter',
    term: 'Gutter',
    aliases: [],
    short: 'The fixed gap between columns in a grid.',
    body: 'Gutters keep columns apart so content does not touch. They are usually the same width across a layout, such as 16px on phones and 24px on desktop. Consistent gutters are one of the quiet signs of a careful layout.',
    related: ['grid', 'whitespace'],
    lesson: 'foundations/grids',
  },
  {
    slug: 'baseline-grid',
    term: 'Baseline grid',
    aliases: [],
    short: 'Evenly spaced horizontal lines that text and spacing sit on.',
    body: 'A baseline grid sets a vertical rhythm, often in 4px or 8px steps. When line heights and gaps are multiples of the same unit, text in neighbouring columns lines up. On the web it is usually approximated with a spacing scale.',
    related: ['grid', 'leading', 'whitespace'],
    lesson: 'foundations/grids',
  },
  {
    slug: 'modular-scale',
    term: 'Modular scale',
    aliases: [],
    short: 'A set of sizes built by multiplying a base size by a fixed ratio.',
    body: 'A modular scale starts at a base, such as 16px, and multiplies by a ratio, such as 1.25, to get each next size. Sizes from one ratio feel related. Most interfaces only need four to six steps of the scale.',
    related: ['type-scale', 'hierarchy'],
    lesson: 'foundations/typography',
  },
  {
    slug: 'type-scale',
    term: 'Type scale',
    aliases: ['type scales', 'font scale'],
    short: 'The fixed set of font sizes an interface is allowed to use.',
    body: 'A type scale limits text to a few sizes, for example 14, 16, 20, 28 and 40px. Fewer sizes make hierarchy clearer and code simpler. If a new size seems needed, the scale is usually missing a decision, not a step.',
    related: ['modular-scale', 'hierarchy', 'font-weight'],
    lesson: 'foundations/typography',
  },
  {
    slug: 'leading',
    term: 'Leading',
    aliases: ['line height', 'line-height'],
    short: 'The vertical distance between lines of text.',
    body: 'Leading is set as line height. Body text reads well at about 1.4 to 1.6 times the font size; large headings need less, around 1.1. Too little leading makes lines collide, too much makes a paragraph fall apart.',
    related: ['measure', 'baseline-grid'],
    lesson: 'foundations/typography',
    matchTerm: false,
  },
  {
    slug: 'tracking',
    term: 'Tracking',
    aliases: ['letter spacing', 'letter-spacing'],
    short: 'Even spacing added or removed across a run of letters.',
    body: 'Tracking changes the space between every letter in a word or line. Large headings often look better slightly tighter; small uppercase labels need a little more. Body text is best left at the font default.',
    related: ['kerning', 'x-height'],
    lesson: 'foundations/typography',
    matchTerm: false,
  },
  {
    slug: 'kerning',
    term: 'Kerning',
    aliases: [],
    short: 'Adjusting the space between two specific letters.',
    body: 'Kerning fixes awkward gaps between particular pairs, such as A and V. Good fonts ship with kerning tables, and browsers apply them by default. You only adjust it by hand in logos and very large display text.',
    related: ['tracking'],
    lesson: 'foundations/typography',
  },
  {
    slug: 'x-height',
    term: 'x-height',
    aliases: [],
    short: 'The height of lowercase letters such as x, measured from the baseline.',
    body: 'Fonts with a tall x-height look larger and read better at small sizes. That is why two fonts at the same pixel size can look different. Compare x-heights when pairing fonts or picking a font for dense interfaces.',
    related: ['serif', 'sans-serif'],
    lesson: 'foundations/typography',
  },
  {
    slug: 'serif',
    term: 'Serif',
    aliases: ['serif typeface', 'serif font'],
    short: 'A typeface with small strokes at the ends of letters.',
    body: 'Serifs come from carved and printed letters. In interfaces, a serif often gives headlines warmth or authority. Modern screens render serifs well, so they work for body text too when the size is generous.',
    related: ['sans-serif', 'x-height'],
    lesson: 'foundations/typography',
  },
  {
    slug: 'sans-serif',
    term: 'Sans serif',
    aliases: ['sans-serif', 'sans'],
    short: 'A typeface without the small strokes at the ends of letters.',
    body: 'Sans serif faces are plain and even, which suits labels, buttons and dense data. Most interfaces use one for body text. Pairing a sans for text with a serif for headlines is a common, reliable choice.',
    related: ['serif', 'x-height'],
    lesson: 'foundations/typography',
  },
  {
    slug: 'font-weight',
    term: 'Font weight',
    aliases: ['font weights', 'type weight'],
    short: 'How thick the strokes of a typeface are, from thin to black.',
    body: 'Weight is written as a number from 100 to 900, where 400 is regular and 700 is bold. Two weights, such as 400 and 600, are enough for most interfaces. Using many weights blurs hierarchy instead of sharpening it.',
    related: ['type-scale', 'hierarchy'],
    lesson: 'foundations/typography',
  },
  {
    slug: 'measure',
    term: 'Measure',
    aliases: ['line length'],
    short: 'The length of a line of text, usually counted in characters.',
    body: 'A comfortable measure for body text is about 45 to 75 characters. Longer lines make it hard to find the start of the next line; shorter lines break reading into choppy pieces. Set a max width on text, not only on the page.',
    related: ['leading', 'grid'],
    lesson: 'foundations/typography',
    matchTerm: false,
  },
  {
    slug: 'color-ramp',
    term: 'Color ramp',
    aliases: ['color ramps', 'color scale', 'tonal scale'],
    short: 'A range of shades of one hue, from very light to very dark.',
    body: 'A ramp gives one color many uses: light steps for backgrounds, middle steps for fills, dark steps for text. Steps are often named 50 to 950. Building ramps in a perceptual space like OKLCH keeps steps evenly spaced.',
    related: ['accent-color', 'neutral', 'semantic-color'],
    lesson: 'foundations/color',
  },
  {
    slug: 'accent-color',
    term: 'Accent color',
    aliases: ['accent'],
    short: 'The one strong color reserved for primary actions and key highlights.',
    body: 'An accent works because it is rare. If it is used for the main button, links and focus, it should not also decorate headings and icons. One accent is usually enough.',
    related: ['color-ramp', 'neutral', 'hierarchy'],
    lesson: 'foundations/color',
  },
  {
    slug: 'neutral',
    term: 'Neutral',
    aliases: ['neutrals', 'neutral colors', 'grays'],
    short: 'The grays and near-whites that make up most of an interface.',
    body: 'Neutrals carry text, borders, surfaces and backgrounds, often more than 90 percent of a screen. A slight tint toward the brand hue makes them feel related to the accent. A good neutral ramp matters more than a clever accent.',
    related: ['color-ramp', 'accent-color'],
    lesson: 'foundations/color',
  },
  {
    slug: 'semantic-color',
    term: 'Semantic color',
    aliases: ['semantic colors', 'status colors'],
    short: 'A color named by its meaning, such as success, warning or danger.',
    body: 'Semantic colors tell people what happened, not what the brand looks like. Name tokens by role, like color-danger, rather than by hue, like red-500. Never rely on color alone; pair it with text or an icon.',
    related: ['design-tokens', 'color-ramp'],
    lesson: 'foundations/color',
  },
  {
    slug: 'wcag',
    term: 'WCAG',
    aliases: ['Web Content Accessibility Guidelines'],
    short: 'The Web Content Accessibility Guidelines, the standard for accessible web content.',
    body: 'WCAG is published by the W3C and is the basis of most accessibility law. Level AA is the common target. It covers contrast, keyboard use, focus, text alternatives and much more.',
    related: ['contrast-ratio', 'focus-ring', 'touch-target'],
    lesson: 'platforms/accessibility',
  },
  {
    slug: 'contrast-ratio',
    term: 'Contrast ratio',
    aliases: ['contrast ratios'],
    short: 'A number from 1:1 to 21:1 that measures how far apart two colors are in lightness.',
    body: 'WCAG AA asks for 4.5:1 for body text and 3:1 for large text and interface parts. The ratio is computed from relative luminance, so hue alone does not help. Check it for every text pair, in light and dark themes.',
    related: ['wcag', 'contrast'],
    lesson: 'platforms/accessibility',
  },
  {
    slug: 'touch-target',
    term: 'Touch target',
    aliases: ['touch targets', 'tap target', 'tap targets', 'hit area'],
    short: 'The area that responds to a tap or click, which can be larger than what is drawn.',
    body: 'A touch target should be at least 44 by 44 points, even when the icon inside is 20px. Small targets cause missed taps and frustration. Padding is the usual way to grow a target without changing the look.',
    related: ['fitts-law', 'wcag'],
    lesson: 'platforms/accessibility',
  },
  {
    slug: 'focus-ring',
    term: 'Focus ring',
    aliases: ['focus rings', 'focus outline', 'focus indicator'],
    short: 'The visible outline that shows which element has keyboard focus.',
    body: 'Keyboard users rely on the focus ring to know where they are. Removing it without a replacement makes a site unusable for them. Use :focus-visible so it shows for keyboards and stays out of the way for mouse clicks.',
    related: ['wcag', 'affordance'],
    lesson: 'platforms/accessibility',
  },
  {
    slug: 'affordance',
    term: 'Affordance',
    aliases: ['affordances'],
    short: 'What an object lets you do, such as a button that can be pressed.',
    body: 'An affordance is a possible action. Interfaces have to show affordances through signifiers, because a flat rectangle does not explain itself. When an element looks clickable and is not, or is clickable and does not look it, people get lost.',
    related: ['signifier', 'feedback'],
    lesson: 'principles/heuristics',
  },
  {
    slug: 'signifier',
    term: 'Signifier',
    aliases: ['signifiers'],
    short: 'A visible cue that tells people an action is possible and where.',
    body: 'Underlines on links, a raised button, a grab handle and a chevron are signifiers. They make affordances discoverable. Removing them for a cleaner look often costs more in confusion than it gains in calm.',
    related: ['affordance', 'feedback'],
    lesson: 'principles/heuristics',
  },
  {
    slug: 'feedback',
    term: 'Feedback',
    aliases: [],
    short: 'The response an interface gives after someone acts.',
    body: 'Feedback confirms that an action was received and shows the result. It can be a pressed state, a spinner, a toast or the new item appearing in a list. Feedback should arrive within about 100 ms, even if the work takes longer.',
    related: ['loading-state', 'toast', 'affordance'],
    lesson: 'interaction/feedback',
  },
  {
    slug: 'empty-state',
    term: 'Empty state',
    aliases: ['empty states'],
    short: 'What a screen shows when there is no content yet.',
    body: 'An empty state is often the first thing a new user sees. A good one explains what will appear here and offers one action to start. A blank area with "No items" wastes that moment.',
    related: ['loading-state', 'progressive-disclosure'],
    lesson: 'interaction/states',
  },
  {
    slug: 'loading-state',
    term: 'Loading state',
    aliases: ['loading states'],
    short: 'What a screen shows while data or an action is in progress.',
    body: 'A loading state tells people that work is happening and roughly what will appear. For short waits, keep the layout stable with a skeleton. For long waits, show progress and let people keep working if possible.',
    related: ['skeleton', 'feedback', 'empty-state'],
    lesson: 'interaction/states',
  },
  {
    slug: 'skeleton',
    term: 'Skeleton',
    aliases: ['skeleton screen', 'skeleton loader', 'skeletons'],
    short: 'A gray placeholder shaped like the content that is about to load.',
    body: 'Skeletons keep the layout from jumping and make waits feel shorter. They should match the real content closely in size and position. A skeleton that looks nothing like the result is worse than a simple spinner.',
    related: ['loading-state'],
    lesson: 'interaction/states',
  },
  {
    slug: 'toast',
    term: 'Toast',
    aliases: ['toasts', 'snackbar'],
    short: 'A short message that appears briefly and then disappears on its own.',
    body: 'Toasts confirm actions that do not need a decision, like "Link copied". They should not carry errors that need attention, because they vanish. Offer an Undo inside the toast when an action can be reversed.',
    related: ['feedback', 'modal'],
    lesson: 'interaction/feedback',
  },
  {
    slug: 'modal',
    term: 'Modal',
    aliases: ['modals', 'modal dialog', 'dialog'],
    short: 'A window that sits above the page and blocks it until closed.',
    body: 'Modals demand attention, so use them only for decisions that must happen now. Each modal needs a clear way out: a close button, the Escape key and a cancel action. Focus should move into the modal and return when it closes.',
    related: ['toast', 'progressive-disclosure', 'focus-ring'],
    lesson: 'interaction/feedback',
  },
  {
    slug: 'progressive-disclosure',
    term: 'Progressive disclosure',
    aliases: [],
    short: 'Showing only what most people need, and revealing the rest on request.',
    body: 'Progressive disclosure keeps a screen simple without removing power. Advanced settings, extra fields and details live behind a link, a toggle or a second step. The risk is hiding something people need often, so watch what they open.',
    related: ['hicks-law', 'empty-state'],
    lesson: 'interaction/forms',
  },
  {
    slug: 'gestalt-principles',
    term: 'Gestalt principles',
    aliases: ['gestalt', 'gestalt principle'],
    short: 'Rules that describe how people group what they see into wholes.',
    body: 'The Gestalt principles come from early twentieth century psychology. They include proximity, similarity, closure, continuity and common region. Designers use them to make groups and relationships obvious without extra lines.',
    related: ['proximity', 'similarity'],
    lesson: 'principles/gestalt',
  },
  {
    slug: 'proximity',
    term: 'Proximity',
    aliases: ['law of proximity'],
    short: 'Things placed close together are seen as a group.',
    body: 'Proximity is the cheapest grouping tool in design. A label should sit closer to its field than to the field above. When spacing is even everywhere, nothing looks grouped.',
    related: ['gestalt-principles', 'whitespace', 'similarity'],
    lesson: 'principles/gestalt',
  },
  {
    slug: 'similarity',
    term: 'Similarity',
    aliases: ['law of similarity'],
    short: 'Things that look alike are seen as related.',
    body: 'Elements with the same color, shape or size read as one kind of thing. That is why all links should look the same and why a different style suggests a different role. Break similarity only when you mean something different.',
    related: ['gestalt-principles', 'proximity'],
    lesson: 'principles/gestalt',
  },
  {
    slug: 'fitts-law',
    term: "Fitts's law",
    aliases: ["Fitts' law", 'Fitts law', "Fitt's law"],
    short: 'The time to reach a target depends on its size and distance.',
    body: "Fitts's law says big, close targets are fast to hit and small, far ones are slow. Put frequent actions near where the pointer or thumb already is, and make them large. Screen edges and corners act like very large targets on desktop.",
    related: ['touch-target', 'hicks-law'],
    lesson: 'principles/laws-of-ux',
  },
  {
    slug: 'hicks-law',
    term: "Hick's law",
    aliases: ['Hicks law', 'Hick-Hyman law'],
    short: 'The time to choose grows with the number of choices.',
    body: "Hick's law explains why long menus and crowded toolbars slow people down. Reduce, group or order the options so the likely choice is easy to find. It applies most when options are unfamiliar; experts scan faster.",
    related: ['fitts-law', 'progressive-disclosure'],
    lesson: 'principles/laws-of-ux',
  },
  {
    slug: 'jakobs-law',
    term: "Jakob's law",
    aliases: ['Jakobs law'],
    short: 'People expect your product to work like the other products they already use.',
    body: "Jakob's law, named after Jakob Nielsen, is a reason to follow conventions. A cart icon at top right and a logo that links home save people from learning again. Break a convention only when the gain is clear and large.",
    related: ['hicks-law', 'pattern'],
    lesson: 'principles/laws-of-ux',
  },
  {
    slug: 'design-tokens',
    term: 'Design tokens',
    aliases: ['design token', 'tokens'],
    short: 'Named values for color, type, spacing and other decisions, shared by design and code.',
    body: 'A token like color-accent or space-4 stores one decision in one place. Changing the token changes every screen that uses it. 1press exports tokens as CSS variables, W3C JSON, Tailwind config and more.',
    related: ['design-system', 'semantic-color'],
    lesson: 'foundations/color',
  },
  {
    slug: 'design-system',
    term: 'Design system',
    aliases: ['design systems'],
    short: 'Tokens, components, rules and examples that make a product look and behave as one.',
    body: 'A design system is the shared source for how a product is built. It saves time and keeps screens consistent across teams. On 1press a system also carries a master prompt, so AI tools can follow it.',
    related: ['design-tokens', 'component', 'pattern'],
  },
  {
    slug: 'component',
    term: 'Component',
    aliases: ['components'],
    short: 'A reusable piece of interface, such as a button, input or card.',
    body: 'Components package structure, style and behaviour so they can be used again. Good components have clear states: default, hover, focus, disabled, loading and error. A small set of solid components beats a large set of loose ones.',
    related: ['design-system', 'pattern'],
  },
  {
    slug: 'pattern',
    term: 'Pattern',
    aliases: ['patterns', 'design pattern', 'UI pattern'],
    short:
      'A proven solution to a common interface problem, such as a pricing table or sign-up flow.',
    body: 'A pattern is bigger than a component: it describes how pieces work together for one job. On 1press a pattern is a curated screen with why points, tokens and a prompt. Patterns are worth copying because many people have already tested them.',
    related: ['component', 'design-system', 'jakobs-law'],
  },
];

const BY_SLUG = new Map(GLOSSARY.map((t) => [t.slug, t]));

/** Look up a glossary term by slug. */
export function findTerm(slug: string): GlossaryTerm | undefined {
  return BY_SLUG.get(slug);
}

export type GlossarySegment = { text: string } | { text: string; slug: string };

export interface LinkGlossaryOptions {
  /** Slugs never to link, e.g. the term of the current glossary page. */
  exclude?: string[];
  /** Slugs already linked on this page. Updated in place so later calls on the page skip them. */
  alreadyLinked: Set<string>;
}

interface Matcher {
  re: RegExp;
  slugFor: Map<string, string>;
}

let cachedMatcher: Matcher | null = null;

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Normalize curly apostrophes so "Fitts’s law" matches "Fitts's law". */
function normalize(s: string): string {
  return s.toLowerCase().replace(/[‘’]/g, "'");
}

function matcher(): Matcher {
  if (cachedMatcher) return cachedMatcher;
  const slugFor = new Map<string, string>();
  for (const t of GLOSSARY) {
    const forms = t.matchTerm === false ? t.aliases : [t.term, ...t.aliases];
    for (const form of forms) {
      const key = normalize(form);
      if (!slugFor.has(key)) slugFor.set(key, t.slug);
    }
  }
  // Longest first, so "contrast ratio" wins over "contrast" at the same position.
  const forms = [...slugFor.keys()].sort((a, b) => b.length - a.length);
  const alternation = forms.map((f) => escapeRegExp(f).replace(/'/g, "['‘’]")).join('|');
  const re = new RegExp(`(?<![\\p{L}\\p{N}_-])(${alternation})(?![\\p{L}\\p{N}_])`, 'giu');
  cachedMatcher = { re, slugFor };
  return cachedMatcher;
}

/**
 * Split text into plain and linked segments. Each term is linked at its first occurrence only,
 * case-insensitively and on whole words, preferring the longest alias. The shared
 * `alreadyLinked` set makes this "once per page" across many calls.
 */
export function linkGlossary(text: string, options: LinkGlossaryOptions): GlossarySegment[] {
  const { re, slugFor } = matcher();
  const exclude = new Set(options.exclude ?? []);
  const out: GlossarySegment[] = [];
  let plain = '';
  let last = 0;
  re.lastIndex = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const found = m[1] as string;
    const slug = slugFor.get(normalize(found));
    if (!slug || exclude.has(slug) || options.alreadyLinked.has(slug)) continue;
    plain += text.slice(last, m.index);
    if (plain) out.push({ text: plain });
    plain = '';
    out.push({ text: found, slug });
    options.alreadyLinked.add(slug);
    last = m.index + found.length;
  }
  plain += text.slice(last);
  if (plain) out.push({ text: plain });
  return out;
}

/** schema.org DefinedTerm structured data for /glossary/[slug]. */
export function glossaryTermJsonLd(term: GlossaryTerm, url: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'DefinedTerm',
    name: term.term,
    alternateName: term.aliases.length ? term.aliases : undefined,
    description: term.short,
    url,
    inDefinedTermSet: {
      '@type': 'DefinedTermSet',
      name: '1press design glossary',
      url: 'https://1press.com/glossary',
    },
  };
}
