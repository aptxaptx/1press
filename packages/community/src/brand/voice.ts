/**
 * Voice guidelines from the feel words and audience: principles, do and don't word lists
 * and sample lines. Plain words, no emoji, no hype.
 */
import type { Brief } from './brief';
import { hashString, pickAt } from './util';

export interface VoicePrinciple {
  title: string;
  detail: string;
}

export interface VoiceSample {
  context: 'headline' | 'button' | 'empty state' | 'error' | 'success' | 'email subject';
  line: string;
}

export interface Voice {
  summary: string;
  principles: VoicePrinciple[];
  /** Words and phrasings that fit the brand. */
  do: string[];
  /** Words to avoid, including hype words. */
  dont: string[];
  samples: VoiceSample[];
}

/** Hype words banned across every generated voice (section 4 and 5). */
export const HYPE_WORDS = [
  'revolutionary',
  'seamless',
  'seamlessly',
  'unleash',
  'supercharge',
  'game-changing',
  'cutting-edge',
  'effortless',
  'magic',
  'magical',
  'next-gen',
  'world-class',
  'blazing',
  'disrupt',
  'synergy',
  'leverage',
  'empower',
  'unlock',
  'elevate',
  'ultimate',
];

interface FeelVoice {
  title: string;
  detail: string;
  do: string[];
  dont: string[];
}

const FEEL_VOICES: Record<string, FeelVoice> = {
  calm: {
    title: 'Steady, not urgent',
    detail: 'Say what happens next without pressure. No countdowns, no exclamation marks.',
    do: ['when you are ready', 'next', 'saved'],
    dont: ['hurry', 'now or never', 'act fast'],
  },
  friendly: {
    title: 'Warm and direct',
    detail: 'Talk like a helpful colleague. Use "you" and short sentences.',
    do: ['you', 'thanks', 'here is'],
    dont: ['dear user', 'kindly', 'per our policy'],
  },
  warm: {
    title: 'Warm and direct',
    detail: 'Talk like a helpful colleague. Use "you" and short sentences.',
    do: ['you', 'thanks', 'welcome back'],
    dont: ['dear user', 'kindly', 'valued customer'],
  },
  bold: {
    title: 'Confident, not loud',
    detail: 'Lead with the verb and the outcome. One claim per sentence, backed by a fact.',
    do: ['start', 'ship', 'done'],
    dont: ['best ever', 'insane', 'crushing it'],
  },
  playful: {
    title: 'Light, never silly',
    detail: 'A small joke is fine in empty states; never in errors or anything about money.',
    do: ['nothing here yet', 'nice', 'all set'],
    dont: ['oopsie', 'yay', 'woohoo'],
  },
  serious: {
    title: 'Exact and accountable',
    detail: 'Name the thing, the number and the time. Prefer facts to adjectives.',
    do: ['by Friday', 'three steps', 'we will'],
    dont: ['probably', 'super', 'awesome'],
  },
  trustworthy: {
    title: 'Plain about risk',
    detail: 'Say what you store, who sees it and how to undo it, before the user asks.',
    do: ['you can undo this', 'only you can see this', 'we never'],
    dont: ['bank-grade', 'military-grade', 'guaranteed'],
  },
  minimal: {
    title: 'Fewer words',
    detail: 'Cut every word that does not change the meaning. Labels are one or two words.',
    do: ['save', 'edit', 'delete'],
    dont: ['click here to', 'in order to', 'please note that'],
  },
  technical: {
    title: 'Precise terms',
    detail: 'Use the real names of things and keep them consistent. Show the command or value.',
    do: ['API key', 'request', 'version'],
    dont: ['thingy', 'stuff', 'the magic happens'],
  },
  elegant: {
    title: 'Quiet confidence',
    detail: 'Short, considered sentences. Let the product carry the weight.',
    do: ['made for', 'considered', 'simple'],
    dont: ['amazing', 'stunning', 'jaw-dropping'],
  },
  natural: {
    title: 'Grounded',
    detail: 'Concrete nouns and everyday verbs. Describe results the user can see.',
    do: ['grow', 'today', 'small steps'],
    dont: ['hack', 'optimize your life', 'biohack'],
  },
};

const ALIASES: Record<string, string> = {
  serene: 'calm',
  quiet: 'calm',
  gentle: 'calm',
  welcoming: 'friendly',
  human: 'friendly',
  cozy: 'warm',
  confident: 'bold',
  energetic: 'bold',
  vibrant: 'bold',
  fun: 'playful',
  creative: 'playful',
  professional: 'serious',
  reliable: 'trustworthy',
  trust: 'trustworthy',
  honest: 'trustworthy',
  simple: 'minimal',
  clean: 'minimal',
  clear: 'minimal',
  precise: 'technical',
  focused: 'technical',
  sharp: 'technical',
  modern: 'technical',
  smart: 'technical',
  luxury: 'elegant',
  luxurious: 'elegant',
  premium: 'elegant',
  refined: 'elegant',
  editorial: 'elegant',
  classic: 'elegant',
  organic: 'natural',
  healthy: 'natural',
  fresh: 'natural',
  growth: 'natural',
  earthy: 'natural',
  soft: 'calm',
};

const BASE_PRINCIPLE: VoicePrinciple = {
  title: 'Plain words',
  detail:
    'Short sentences, common words, no hype and no emoji. Say what it does, not how it feels.',
};

function voiceFor(word: string): FeelVoice | undefined {
  const w = word.toLowerCase();
  return FEEL_VOICES[w] ?? FEEL_VOICES[ALIASES[w] ?? ''];
}

function sentenceCase(s: string): string {
  const t = s.trim().replace(/[.!]+$/, '');
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}

/** Strip anything that is not plain text (emoji, pictographs) from a line. */
export function stripEmoji(s: string): string {
  return s
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function buildVoice(
  brief: Pick<Brief, 'name' | 'whatItDoes' | 'audience' | 'feel'>,
  variant = 0,
): Voice {
  const principles: VoicePrinciple[] = [BASE_PRINCIPLE];
  const doWords: string[] = [];
  const dontWords: string[] = [];
  for (const word of brief.feel) {
    const v = voiceFor(word);
    if (!v || principles.some((p) => p.title === v.title)) continue;
    principles.push({ title: v.title, detail: v.detail });
    doWords.push(...v.do);
    dontWords.push(...v.dont);
  }
  if (principles.length < 3) {
    principles.push({
      title: 'Write for the reader',
      detail: `Write for ${brief.audience.replace(/[.]+$/, '')}. Use their words, not ours.`,
    });
  }
  if (principles.length < 3) {
    principles.push({
      title: 'One idea per sentence',
      detail: 'If a sentence needs a comma and an "and", split it.',
    });
  }

  const name = brief.name.trim();
  const does = sentenceCase(stripEmoji(brief.whatItDoes));
  const h = hashString(`${name.toLowerCase()}~${variant}`);
  const headlines = [`${does}.`, `${name}. ${does}.`, `${does}, without the busywork.`];
  const buttons = ['Get started', 'Try it free', 'Start now', 'Create your first one'];
  const empties = [
    'Nothing here yet. Create your first one to see it here.',
    'No items yet. They will show up here once you add one.',
    'This is empty for now. Add something to get going.',
  ];
  const errors = [
    'That did not save. Check your connection and try again.',
    'Something went wrong on our side. Your work is safe; try again in a minute.',
  ];
  const successes = ['Saved.', 'Done. You can undo this for 10 seconds.', 'All set.'];
  const subjects = [
    `Your ${name} week in review`,
    `What is new in ${name}`,
    `Three things to try in ${name}`,
  ];

  const raw: VoiceSample[] = [
    { context: 'headline', line: pickAt(headlines, h) },
    { context: 'button', line: pickAt(buttons, h >>> 3) },
    { context: 'empty state', line: pickAt(empties, h >>> 6) },
    { context: 'error', line: pickAt(errors, h >>> 9) },
    { context: 'success', line: pickAt(successes, h >>> 12) },
    { context: 'email subject', line: pickAt(subjects, h >>> 15) },
  ];
  const samples = raw.map((s) => ({ ...s, line: stripEmoji(s.line) }));

  const feel = brief.feel.join(', ');
  return {
    summary: `${name} sounds ${feel}: plain words for ${brief.audience.replace(/[.]+$/, '')}.`,
    principles,
    do: [...new Set(['you', 'we', ...doWords])],
    dont: [...new Set([...dontWords, ...HYPE_WORDS, 'emoji', 'exclamation marks'])],
    samples,
  };
}

/** True when the text contains a hype word or emoji. */
export function hasHype(text: string): boolean {
  const lower = text.toLowerCase();
  if (/\p{Extended_Pictographic}/u.test(text)) return true;
  return HYPE_WORDS.some((w) => new RegExp(`(^|[^a-z-])${w}([^a-z-]|$)`).test(lower));
}
