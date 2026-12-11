/**
 * Roast mode (CLAUDE.md sections 4 and 13): the same findings as an honest, funny roast with the
 * fixes underneath. About the design only, never the person who made it.
 */
import type { Mark, TasteResult } from '@1press/taste';

/** Words and phrases a roast line may never contain. */
export const ROAST_BANNED = [
  'stupid',
  'idiot',
  'idiotic',
  'lazy',
  'ugly person',
  'you suck',
  'loser',
  'dumb',
  'moron',
  'pathetic',
  'incompetent',
  'clueless',
  'brainless',
  'talentless',
  'worthless',
  'hack',
  'amateur',
  'embarrassing yourself',
  'shame on',
  'fire the designer',
  'old',
  'fat',
  'kill',
  'hate',
];

const BANNED_RE = new RegExp(
  `\\b(${ROAST_BANNED.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`,
  'i',
);
/** Second person in any form: roasts talk about "this page", never "you". */
const SECOND_PERSON_RE = /\b(you|your|yours|yourself|you're|youre|ya|u)\b|\byou['’](re|ve|ll|d)\b/i;
/** Lines that drift from the design to the maker. */
const PERSON_RE =
  /\b(designer|developer|founder|whoever|the person|the author|they clearly|their taste)\b/i;

/** True when a line is about the design: no banned words, no second person, no maker. */
export function isAboutDesign(line: string): boolean {
  if (!line.trim()) return false;
  return !BANNED_RE.test(line) && !SECOND_PERSON_RE.test(line) && !PERSON_RE.test(line);
}

/** Two or three lines per rule; picked deterministically from the seed. */
export const ROAST_TEMPLATES: Record<string, string[]> = {
  contrast: [
    'Some of this text is so faint it reads like a rumor.',
    'Text at this contrast ratio is a secret, not a sentence.',
    'The low-contrast text is whispering in a room that needs it to speak up.',
  ],
  focus: [
    'The focus outline was removed and nothing took its place, so keyboard navigation is a guessing game.',
    'Tab through this page and the focus vanishes like a magician with no encore.',
  ],
  'ai-default-look': [
    'Indigo-to-purple gradient, centered hero, rounded cards: this page could be any of ten thousand launch pages.',
    'If a template had a template, it would look like this.',
    'This layout has been generated so many times it has frequent-flyer miles.',
  ],
  'emoji-icons': [
    'The emoji are doing the job icons were hired for, and it shows.',
    'A rocket emoji does not make the feature faster.',
    'The icon set here is whatever the keyboard had in stock.',
  ],
  'hype-copy': [
    'The copy promises a revolution; the page delivers a signup form.',
    'Words like "supercharge" are doing the heavy lifting the product claims should do.',
    'So much is being unleashed and elevated here that the actual feature got lost in the launch.',
  ],
  'type-scale': [
    'This page has more font sizes than a stairwell has steps.',
    'The type scale reads like a ransom note with a design budget.',
  ],
  typefaces: [
    'Several typefaces walk into a page. None of them agree on the mood.',
    'The fonts are holding a group chat and nobody is listening.',
  ],
  weights: [
    'The font weights cover the whole gym, from thin to black. Two would carry the load.',
    'Every weight in the family got a speaking part.',
  ],
  'color-count': [
    'Every hue got an invite to this palette, and they all showed up.',
    'The palette has more accents than a language exchange. One would do the talking.',
  ],
  effects: [
    'Glows, blurs and pulses: this is less an interface, more a light show.',
    'The effects budget clearly outspent the content budget.',
    'Something on this page is always pulsing, as if the layout needs a heartbeat to prove it works.',
  ],
  shadows: [
    'The shadows are so heavy the cards look like they are hovering out of fear.',
    'Every card floats. With this much elevation the page needs air traffic control.',
  ],
  radius: [
    'The corners cannot agree on how round to be.',
    'Some corners are sharp, some are soft, some are pills. The shapes are in a custody dispute.',
  ],
  'spacing-grid': [
    'The spacing values look picked by dice. A 4px grid would calm the rhythm.',
    'Margins of 13, 15 and 22 pixels: the layout is improvising jazz.',
  ],
  'eyebrow-labels': [
    'Tiny uppercase labels hover over the headings like spoilers nobody asked for.',
    'Every heading has a little shouting label on top. The headings were doing fine alone.',
  ],
  'touch-targets': [
    'These buttons are so small a thumb needs a reservation.',
    'Tapping these targets on a phone is a precision sport.',
  ],
  'missing-states': [
    'The buttons have exactly one mood. Hover, disabled and error states are missing.',
    'This interface only knows the happy path; the moment something goes wrong it has no words.',
  ],
  'alt-text': [
    'The images are silent to screen readers. A few words of alt text would fix that.',
    'To a screen reader these images are just a shrug.',
  ],
};

const GENERIC = [
  'This part needs another pass before it earns its place.',
  'One more round of restraint would help here.',
];

export interface RoastBand {
  min: number;
  headlines: string[];
}

export const ROAST_HEADLINES: RoastBand[] = [
  {
    min: 90,
    headlines: [
      'Hard to roast. This is restrained work.',
      'Not much to roast here; the basics are all in place.',
    ],
  },
  {
    min: 75,
    headlines: [
      'Solid bones, a few loose screws.',
      'Close to great. A handful of details are letting it down.',
    ],
  },
  {
    min: 60,
    headlines: [
      'Decent, with some habits worth breaking.',
      'The structure is fine; the details are noisy.',
    ],
  },
  {
    min: 40,
    headlines: [
      'This page is trying very hard, and it shows.',
      'Plenty here to work with, and plenty to remove.',
    ],
  },
  {
    min: 0,
    headlines: [
      'This page has every trend and none of the restraint.',
      'Everything is turned up to eleven, including the problems.',
    ],
  },
];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pick<T>(xs: T[], seed: number, key: string): T | undefined {
  if (!xs.length) return undefined;
  return xs[(hash(key) + Math.abs(Math.floor(seed))) % xs.length];
}

export interface Roast {
  headline: string;
  lines: string[];
  /** The fixes underneath, one per roasted mark, same order as lines. */
  fixes: string[];
}

/** Roast a taste result. Deterministic for a given seed. */
export function roast(result: TasteResult, seed = 0): Roast {
  const band =
    ROAST_HEADLINES.find((b) => result.score >= b.min) ??
    ROAST_HEADLINES[ROAST_HEADLINES.length - 1];
  const headline = pick(band?.headlines ?? [], seed, 'headline') ?? 'Here is the honest read.';
  const lines: string[] = [];
  const fixes: string[] = [];
  const seen = new Set<string>();
  const top: Mark[] = [];
  for (const m of result.marks) {
    if (seen.has(m.rule)) continue;
    seen.add(m.rule);
    top.push(m);
    if (top.length >= 6) break;
  }
  for (const m of top) {
    const line = pick(ROAST_TEMPLATES[m.rule] ?? GENERIC, seed, m.rule) ?? '';
    lines.push(isAboutDesign(line) ? line : (GENERIC[0] ?? ''));
    fixes.push(m.fix);
  }
  if (!lines.length) lines.push('No marks to roast. The page follows the standard.');
  return { headline, lines, fixes };
}
