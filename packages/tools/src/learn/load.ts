/**
 * Server-only lesson loading. Import from '@1press/tools/learn/load' in server components,
 * route handlers or build scripts; never from client components (it uses node:fs).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseLesson, sortLessons, type Lesson } from './lessons';

/** packages/tools/content/lessons, resolved relative to this file. */
export const DEFAULT_LESSONS_DIR = fileURLToPath(
  new URL('../../content/lessons/', import.meta.url),
);

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (name.endsWith('.md')) out.push(full);
  }
  return out;
}

/** Read and parse every lesson under `dir` (one folder per track), sorted by track and position. */
export function loadLessons(dir: string = DEFAULT_LESSONS_DIR): Lesson[] {
  return sortLessons(walk(dir).map((path) => parseLesson(readFileSync(path, 'utf8'), path)));
}

/** Load one lesson by key ("track/slug"), or undefined. */
export function loadLesson(key: string, dir: string = DEFAULT_LESSONS_DIR): Lesson | undefined {
  return loadLessons(dir).find((l) => l.key === key);
}
