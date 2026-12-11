import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { getSessionUser, isCurator } from '@/lib/auth';
import { repoRoot } from '@/lib/press/storage';
import { parseFrames, parseStep, type Frame, type Step } from './parse';

export function timemachineDir(): string {
  return path.resolve(
    /*turbopackIgnore: true*/ process.env.TIMEMACHINE_DIR ?? path.join(repoRoot(), 'timemachine'),
  );
}

/**
 * Public on staging and in development; staff-only in production (section 40). Staging builds
 * set ONEPRESS_STAGING=1.
 */
export async function canViewTimemachine(): Promise<boolean> {
  if (process.env.NODE_ENV !== 'production' || process.env.ONEPRESS_STAGING === '1') return true;
  return isCurator(await getSessionUser());
}

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

export async function loadTimemachine(): Promise<{ frames: Frame[]; steps: Step[] }> {
  const root = timemachineDir();
  if (!existsSync(root)) return { frames: [], steps: [] };
  const framesDir = path.join(root, 'frames');
  const [index, notes] = await Promise.all([
    readFile(path.join(framesDir, 'index.txt'), 'utf8').catch(() => ''),
    readJson(path.join(framesDir, 'notes.json'), {}),
  ]);
  const frames = parseFrames(index, notes).filter((f) =>
    existsSync(path.join(framesDir, f.file)),
  );
  const steps: Step[] = [];
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === 'frames') continue;
    const dir = path.join(root, entry.name);
    const meta = await readJson(path.join(dir, 'meta.json'), null);
    if (!meta) continue;
    const step = parseStep(entry.name, meta, await readdir(dir));
    if (step) steps.push(step);
  }
  steps.sort((a, b) => a.at - b.at);
  return { frames, steps };
}
