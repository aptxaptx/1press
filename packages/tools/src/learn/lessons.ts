/**
 * Lessons for /learn (CLAUDE.md section 17). Browser safe: parsing, lint and structured data.
 * Reading lessons from disk lives in ./load.ts (server only).
 */
import { GLOSSARY } from './glossary';
import {
  blockText,
  frontmatterList,
  parseMarkdown,
  type MdBlock,
  type QuizBlock,
} from './markdown';

export type TrackSlug =
  'foundations' | 'principles' | 'interaction' | 'platforms' | 'history' | 'ai-era';

export interface Track {
  slug: TrackSlug;
  name: string;
  description: string;
}

/** Tracks in display order. */
export const TRACKS: readonly Track[] = [
  {
    slug: 'foundations',
    name: 'Foundations',
    description:
      'Hierarchy, grids, typography, color and spacing: the parts every screen is made of.',
  },
  {
    slug: 'principles',
    name: 'Principles',
    description: 'Gestalt, the laws of UX and usability heuristics: why some layouts just work.',
  },
  {
    slug: 'interaction',
    name: 'Interaction',
    description: 'States, feedback and forms: how an interface responds when people use it.',
  },
  {
    slug: 'platforms',
    name: 'Platforms',
    description: 'Accessibility and the conventions of the web, iOS and Android.',
  },
  {
    slug: 'history',
    name: 'History',
    description: 'Swiss style, Dieter Rams and the ideas modern interfaces still borrow.',
  },
  {
    slug: 'ai-era',
    name: 'AI-era design',
    description:
      'Chat interfaces, agents and how to avoid the look every AI tool produces by default.',
  },
];

const TRACK_SLUGS = new Set<string>(TRACKS.map((t) => t.slug));

export function isTrackSlug(s: string): s is TrackSlug {
  return TRACK_SLUGS.has(s);
}

export function findTrack(slug: string): Track | undefined {
  return TRACKS.find((t) => t.slug === slug);
}

export interface Lesson {
  /** "track/slug", used in /learn/[track]/[slug] and in pattern why points. */
  key: string;
  track: TrackSlug;
  slug: string;
  title: string;
  summary: string;
  position: number;
  /** Principle slug that pattern why points reference. */
  principle: string;
  /** Library screen ids or slugs used as illustrations. May be empty. */
  screens: string[];
  /** Glossary slugs this lesson introduces. */
  glossary: string[];
  blocks: MdBlock[];
  quizzes: QuizBlock[];
  /** Source path, for error messages. */
  path: string;
  /** Parse problems; lintLesson reports them. */
  errors: string[];
}

export class LessonParseError extends Error {
  constructor(
    readonly path: string,
    message: string,
  ) {
    super(`${path}: ${message}`);
    this.name = 'LessonParseError';
  }
}

/**
 * Parse one lesson file. Throws LessonParseError only when the lesson cannot be identified
 * (missing title or an unknown track); everything else is collected in `errors` for lint.
 */
export function parseLesson(source: string, path: string): Lesson {
  const doc = parseMarkdown(source);
  const fm = doc.frontmatter;
  const errors = [...doc.errors];
  const title = fm.title?.trim();
  if (!title) throw new LessonParseError(path, 'frontmatter needs "title"');
  const track = fm.track?.trim() ?? '';
  if (!isTrackSlug(track)) throw new LessonParseError(path, `unknown track "${track}"`);

  const fileSlug = path.split(/[\\/]/).pop()?.replace(/\.md$/, '') ?? '';
  const slug = fm.slug?.trim() || fileSlug;
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug))
    errors.push(`slug "${slug}" must be lowercase words joined by hyphens`);
  const parts = path.split(/[\\/]/);
  const dir = parts[parts.length - 2];
  if (dir && TRACK_SLUGS.has(dir) && dir !== track)
    errors.push(`file is in "${dir}" but frontmatter track is "${track}"`);

  const position = Number(fm.position);
  if (!Number.isInteger(position) || position < 1)
    errors.push('frontmatter "position" must be a whole number from 1');
  if (!fm.summary) errors.push('frontmatter needs "summary"');
  if (!fm.principle) errors.push('frontmatter needs "principle"');

  return {
    key: `${track}/${slug}`,
    track,
    slug,
    title,
    summary: fm.summary?.trim() ?? '',
    position: Number.isInteger(position) ? position : 0,
    principle: fm.principle?.trim() ?? '',
    screens: frontmatterList(fm.screens),
    glossary: frontmatterList(fm.glossary),
    blocks: doc.blocks,
    quizzes: doc.blocks.filter((b): b is QuizBlock => b.type === 'quiz'),
    path,
    errors,
  };
}

/** Sort lessons by track order, then position. */
export function sortLessons(lessons: readonly Lesson[]): Lesson[] {
  const order = new Map(TRACKS.map((t, i) => [t.slug, i]));
  return [...lessons].sort(
    (a, b) =>
      (order.get(a.track) ?? 99) - (order.get(b.track) ?? 99) ||
      a.position - b.position ||
      a.slug.localeCompare(b.slug),
  );
}

/** Lessons grouped by track, in track order, each sorted by position. */
export function lessonsByTrack(lessons: readonly Lesson[]): { track: Track; lessons: Lesson[] }[] {
  const sorted = sortLessons(lessons);
  return TRACKS.map((track) => ({ track, lessons: sorted.filter((l) => l.track === track.slug) }));
}

/** Previous and next lesson within the same track. */
export function lessonNeighbours(
  lessons: readonly Lesson[],
  key: string,
): { prev?: Lesson; next?: Lesson } {
  const lesson = lessons.find((l) => l.key === key);
  if (!lesson) return {};
  const inTrack = sortLessons(lessons.filter((l) => l.track === lesson.track));
  const i = inTrack.findIndex((l) => l.key === key);
  return { prev: inTrack[i - 1], next: inTrack[i + 1] };
}

function countWords(s: string): number {
  return s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/** Words in the lesson body, including do, dont and quiz text. */
export function wordCount(lesson: Pick<Lesson, 'blocks'>): number {
  return lesson.blocks.reduce((sum, b) => sum + countWords(blockText(b)), 0);
}

export const WORDS_PER_MINUTE = 200;

/** Reading time in whole minutes at 200 words per minute, rounded up. */
export function readingMinutes(words: number): number {
  if (words <= 0) return 0;
  return Math.ceil(words / WORDS_PER_MINUTE);
}

export const HYPE_WORDS = [
  'revolutionary',
  'seamless',
  'supercharge',
  'unleash',
  'game-changing',
  'cutting-edge',
  'next-gen',
  'effortless',
  'elevate',
  'empower',
  'world-class',
  'unlock',
] as const;

const HYPE_RE = new RegExp(
  `(?<![\\p{L}-])(${HYPE_WORDS.map((w) => w.replace(/-/g, '[- ]?')).join('|')})(s|d|ed|es|ing|ingly|ly|ment|ments)?(?![\\p{L}])`,
  'giu',
);
const EMOJI_RE = /\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}]|\uFE0F/u;

/** Hype words found in a text (lowercased, deduplicated). */
export function findHypeWords(text: string): string[] {
  const found = new Set<string>();
  for (const m of text.matchAll(HYPE_RE)) found.add((m[0] as string).toLowerCase());
  return [...found];
}

export function hasEmoji(text: string): boolean {
  return EMOJI_RE.test(text);
}

export interface LessonProblem {
  rule:
    | 'parse'
    | 'reading-time'
    | 'quiz'
    | 'examples'
    | 'summary'
    | 'emoji'
    | 'hype'
    | 'glossary'
    | 'frontmatter';
  message: string;
}

export const MIN_MINUTES = 3;
export const MAX_MINUTES = 5;
export const MAX_SUMMARY = 160;

/** Content lint for one lesson (the "content lint" in the self-check loop). Empty means it passes. */
export function lintLesson(
  lesson: Lesson,
  glossarySlugs: Iterable<string> = GLOSSARY.map((t) => t.slug),
): LessonProblem[] {
  const problems: LessonProblem[] = lesson.errors.map((message) => ({
    rule: 'parse' as const,
    message,
  }));
  const words = wordCount(lesson);
  const minutes = readingMinutes(words);
  if (minutes < MIN_MINUTES || minutes > MAX_MINUTES) {
    problems.push({
      rule: 'reading-time',
      message: `${words} words is ${minutes} min; lessons must read in ${MIN_MINUTES} to ${MAX_MINUTES} min (${(MIN_MINUTES - 1) * WORDS_PER_MINUTE + 1} to ${MAX_MINUTES * WORDS_PER_MINUTE} words)`,
    });
  }

  if (lesson.quizzes.length === 0)
    problems.push({ rule: 'quiz', message: 'needs at least one quiz' });
  lesson.quizzes.forEach((q, i) => {
    const correct = q.options.filter((o) => o.correct).length;
    if (correct !== 1)
      problems.push({
        rule: 'quiz',
        message: `quiz ${i + 1} has ${correct} correct answers; it needs exactly 1`,
      });
    if (q.options.length < 2)
      problems.push({ rule: 'quiz', message: `quiz ${i + 1} needs at least two options` });
    if (!q.why.trim()) problems.push({ rule: 'quiz', message: `quiz ${i + 1} needs a "why"` });
    if (!q.question.trim())
      problems.push({ rule: 'quiz', message: `quiz ${i + 1} needs a question` });
  });

  const dos = lesson.blocks.filter((b) => b.type === 'do').length;
  const donts = lesson.blocks.filter((b) => b.type === 'dont').length;
  if (dos < 1 || donts < 1)
    problems.push({
      rule: 'examples',
      message: `needs at least one do and one dont (has ${dos} and ${donts})`,
    });

  if (!lesson.summary) problems.push({ rule: 'summary', message: 'summary is empty' });
  if (lesson.summary.length > MAX_SUMMARY) {
    problems.push({
      rule: 'summary',
      message: `summary is ${lesson.summary.length} characters; max ${MAX_SUMMARY}`,
    });
  }
  if (!lesson.principle) problems.push({ rule: 'frontmatter', message: 'principle is empty' });

  const allText = [lesson.title, lesson.summary, ...lesson.blocks.map(blockText)].join('\n');
  if (hasEmoji(allText)) problems.push({ rule: 'emoji', message: 'contains emoji' });
  const hype = findHypeWords(allText);
  if (hype.length) problems.push({ rule: 'hype', message: `hype words: ${hype.join(', ')}` });

  const known = new Set(glossarySlugs);
  for (const slug of lesson.glossary) {
    if (!known.has(slug))
      problems.push({ rule: 'glossary', message: `glossary term "${slug}" does not exist` });
  }
  return problems;
}

/** First publication of the lesson library; a lesson's own `published` date wins when set. */
export const LESSONS_PUBLISHED = '2026-12-11';

/** schema.org Article structured data for a lesson page (CLAUDE.md section 25). */
export function lessonJsonLd(lesson: Lesson, url: string): Record<string, unknown> {
  const published = (lesson as Lesson & { published?: string }).published ?? LESSONS_PUBLISHED;
  const track = findTrack(lesson.track);
  const words = wordCount(lesson);
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: lesson.title,
    description: lesson.summary,
    url,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    datePublished: published,
    inLanguage: 'en',
    articleSection: track?.name ?? lesson.track,
    wordCount: words,
    timeRequired: `PT${readingMinutes(words)}M`,
    keywords: lesson.glossary
      .map((slug) => GLOSSARY.find((t) => t.slug === slug)?.term ?? slug)
      .join(', '),
    isAccessibleForFree: true,
    author: { '@type': 'Organization', name: '1press', url: 'https://1press.com' },
    publisher: { '@type': 'Organization', name: '1press', url: 'https://1press.com' },
  };
}
