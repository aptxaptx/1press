/**
 * Progress, daily drill streaks and badges for /learn (CLAUDE.md section 17). Pure functions:
 * the same logic runs on local progress for signed-out visitors and on account progress.
 * Days are UTC calendar days written 'YYYY-MM-DD'.
 */
import { TRACKS, type TrackSlug } from './lessons';

export type Day = string;

export interface Streak {
  current: number;
  longest: number;
  lastDay: Day | null;
}

export interface LessonCompletion {
  /** ISO timestamp of the first completion. */
  completedAt: string;
  /** Best quiz score 0..100. */
  quizScore: number;
}

export interface DrillAnswer {
  correct: boolean;
  day: Day;
}

export interface LocalProgress {
  /** Keyed by lesson key ("track/slug"). */
  completed: Record<string, LessonCompletion>;
  /** Keyed by drill id. */
  drills: Record<string, DrillAnswer>;
  streak: Streak;
}

export const EMPTY_STREAK: Streak = { current: 0, longest: 0, lastDay: null };

export function emptyProgress(): LocalProgress {
  return { completed: {}, drills: {}, streak: { ...EMPTY_STREAK } };
}

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Days since 1970-01-01 for a 'YYYY-MM-DD' string. Throws on an invalid day. */
export function dayNumber(day: Day): number {
  const m = DAY_RE.exec(day);
  if (!m) throw new RangeError(`invalid day "${day}"`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const ms = Date.UTC(y, mo - 1, d);
  const check = new Date(ms);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) {
    throw new RangeError(`invalid day "${day}"`);
  }
  return Math.round(ms / 86_400_000);
}

/** The UTC day of a date, as 'YYYY-MM-DD'. */
export function utcDay(date: Date = new Date()): Day {
  return date.toISOString().slice(0, 10);
}

/**
 * Update a streak for activity on `today`. Same day: unchanged. Next day: +1. A gap: back to 1.
 * A day earlier than lastDay (clock skew) leaves the streak unchanged.
 */
export function updateStreak(prev: Streak, today: Day): Streak {
  const t = dayNumber(today);
  if (prev.lastDay === null)
    return { current: 1, longest: Math.max(prev.longest, 1), lastDay: today };
  const diff = t - dayNumber(prev.lastDay);
  if (diff <= 0) return prev;
  const current = diff === 1 ? prev.current + 1 : 1;
  return { current, longest: Math.max(prev.longest, current), lastDay: today };
}

/** The streak as it should be shown on `today`: 0 if the last activity was before yesterday. */
export function displayStreak(streak: Streak, today: Day): number {
  if (streak.lastDay === null) return 0;
  return dayNumber(today) - dayNumber(streak.lastDay) <= 1 ? streak.current : 0;
}

/** Index of the drill for a UTC day. Deterministic, and cycles through every drill before repeating. */
export function dailyDrillIndex(day: Day, count: number): number {
  if (!Number.isInteger(count) || count <= 0)
    throw new RangeError('count must be a positive integer');
  const n = dayNumber(day);
  return ((n % count) + count) % count;
}

export interface Badge {
  id: string;
  name: string;
  description: string;
}

export const BADGES: readonly Badge[] = [
  { id: 'first-lesson', name: 'First lesson', description: 'Finished your first lesson.' },
  ...TRACKS.map((t) => ({
    id: `track-complete-${t.slug}`,
    name: `${t.name} complete`,
    description: `Finished every lesson in ${t.name}.`,
  })),
  {
    id: 'all-foundations',
    name: 'Solid foundations',
    description: 'Finished every Foundations lesson with a perfect quiz.',
  },
  { id: 'streak-7', name: 'Seven days', description: 'Did the daily drill seven days in a row.' },
  {
    id: 'streak-30',
    name: 'Thirty days',
    description: 'Did the daily drill thirty days in a row.',
  },
  { id: 'drills-50', name: 'Fifty drills', description: 'Answered fifty taste drills.' },
];

/** Lessons that exist, so track badges know what "every lesson" means. */
export type LessonCatalog = ReadonlyArray<{ key: string; track: TrackSlug | string }>;

/** Badges earned by this progress, in BADGES order. */
export function earnedBadges(progress: LocalProgress, catalog: LessonCatalog): Badge[] {
  const done = progress.completed;
  const earned = new Set<string>();
  if (Object.keys(done).length > 0) earned.add('first-lesson');
  for (const t of TRACKS) {
    const keys = catalog.filter((l) => l.track === t.slug).map((l) => l.key);
    if (keys.length > 0 && keys.every((k) => done[k])) earned.add(`track-complete-${t.slug}`);
    if (
      t.slug === 'foundations' &&
      keys.length > 0 &&
      keys.every((k) => (done[k]?.quizScore ?? 0) >= 100)
    ) {
      earned.add('all-foundations');
    }
  }
  if (progress.streak.longest >= 7) earned.add('streak-7');
  if (progress.streak.longest >= 30) earned.add('streak-30');
  if (Object.keys(progress.drills).length >= 50) earned.add('drills-50');
  return BADGES.filter((b) => earned.has(b.id));
}

/**
 * Merge signed-out local progress into account progress on sign-in. Completed lessons and drill
 * answers are unioned; for a lesson in both, the best quiz score and the earliest completion are
 * kept; for a drill in both, the earliest answer is kept (first attempts count). The streak takes
 * current and lastDay from whichever side was active most recently, and the longest of both.
 */
export function mergeProgress(local: LocalProgress, remote: LocalProgress): LocalProgress {
  const completed: Record<string, LessonCompletion> = { ...remote.completed };
  for (const [key, l] of Object.entries(local.completed)) {
    const r = completed[key];
    completed[key] = r
      ? {
          completedAt: l.completedAt < r.completedAt ? l.completedAt : r.completedAt,
          quizScore: Math.max(l.quizScore, r.quizScore),
        }
      : { ...l };
  }

  const drills: Record<string, DrillAnswer> = { ...remote.drills };
  for (const [id, l] of Object.entries(local.drills)) {
    const r = drills[id];
    drills[id] = r && r.day <= l.day ? r : { ...l };
  }

  const a = local.streak;
  const b = remote.streak;
  let recent: Streak;
  if (a.lastDay === null) recent = b;
  else if (b.lastDay === null) recent = a;
  else if (a.lastDay === b.lastDay) recent = a.current >= b.current ? a : b;
  else recent = a.lastDay > b.lastDay ? a : b;
  const streak: Streak = {
    current: recent.current,
    lastDay: recent.lastDay,
    longest: Math.max(a.longest, b.longest, recent.current),
  };
  return { completed, drills, streak };
}

/** Record a drill answer for today: stores the first answer per drill and advances the streak. */
export function recordDrill(
  progress: LocalProgress,
  drillId: string,
  correct: boolean,
  today: Day,
): LocalProgress {
  const drills = progress.drills[drillId]
    ? progress.drills
    : { ...progress.drills, [drillId]: { correct, day: today } };
  return { ...progress, drills, streak: updateStreak(progress.streak, today) };
}

/** Record a lesson completion, keeping the best score and the first completion time. */
export function recordLesson(
  progress: LocalProgress,
  key: string,
  quizScore: number,
  at: string,
): LocalProgress {
  const prev = progress.completed[key];
  const entry: LessonCompletion = prev
    ? { completedAt: prev.completedAt, quizScore: Math.max(prev.quizScore, quizScore) }
    : { completedAt: at, quizScore };
  return { ...progress, completed: { ...progress.completed, [key]: entry } };
}
