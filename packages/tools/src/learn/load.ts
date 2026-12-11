/**
 * Server-only lesson loading. Import from '@1press/tools/learn/load' in server components,
 * route handlers or build scripts; never from client components (it uses node:fs).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseLesson, sortLessons, type Lesson } from './lessons';

/**
 * packages/tools/content/lessons, found by walking up from the working directory (apps/web under
 * Next, packages/tools under vitest, the repo root in scripts). Not resolved with
 * new URL(..., import.meta.url): bundlers such as Turbopack treat that as an asset import.
 * ONEPRESS_LESSONS_DIR overrides it.
 */
export function defaultLessonsDir(start: string = process.cwd()): string {
  const override = process.env.ONEPRESS_LESSONS_DIR;
  if (override) return override;
  let dir = start;
  for (;;) {
    for (const candidate of [
      join(dir, 'packages', 'tools', 'content', 'lessons'),
      join(dir, 'content', 'lessons'),
    ]) {
      if (
        existsSync(/*turbopackIgnore: true*/ candidate) &&
        existsSync(/*turbopackIgnore: true*/ join(candidate, 'foundations'))
      )
        return candidate;
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error(
    `packages/tools/content/lessons not found above ${start}; set ONEPRESS_LESSONS_DIR`,
  );
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(/*turbopackIgnore: true*/ dir).sort()) {
    const full = join(dir, name);
    if (statSync(/*turbopackIgnore: true*/ full).isDirectory()) out.push(...walk(full));
    else if (name.endsWith('.md')) out.push(full);
  }
  return out;
}

/** Read and parse every lesson under `dir` (one folder per track), sorted by track and position. */
export function loadLessons(dir: string = defaultLessonsDir()): Lesson[] {
  return sortLessons(
    walk(dir).map((path) =>
      parseLesson(readFileSync(/*turbopackIgnore: true*/ path, 'utf8'), path),
    ),
  );
}

/** Load one lesson by key ("track/slug"), or undefined. */
export function loadLesson(key: string, dir: string = defaultLessonsDir()): Lesson | undefined {
  return loadLessons(dir).find((l) => l.key === key);
}
