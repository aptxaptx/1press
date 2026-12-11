/** Server-only lesson data for /learn and /glossary (loadLessons reads node:fs). */
import { cache } from 'react';
import { loadLessons } from '@1press/tools/learn/load';
import {
  findTrack,
  readingMinutes,
  wordCount,
  type Lesson,
  type Track,
} from '@1press/tools/learn/client';

/** Every lesson, read from disk once per render pass (pages are statically generated). */
export const allLessons = cache((): Lesson[] => loadLessons());

export function lessonHref(l: Pick<Lesson, 'track' | 'slug'>): string {
  return `/learn/${l.track}/${l.slug}`;
}

export function trackHref(t: Pick<Track, 'slug'>): string {
  return `/learn/${t.slug}`;
}

export function lessonMinutes(l: Lesson): number {
  return Math.max(1, readingMinutes(wordCount(l)));
}

export function lessonByKey(key: string): Lesson | undefined {
  return allLessons().find((l) => l.key === key);
}

export function trackOf(l: Lesson): Track {
  const t = findTrack(l.track);
  if (!t) throw new Error(`unknown track ${l.track}`);
  return t;
}

/** The lesson list the client needs for badges ("every lesson in a track"). */
export function lessonCatalog(): { key: string; track: string }[] {
  return allLessons().map((l) => ({ key: l.key, track: l.track }));
}
