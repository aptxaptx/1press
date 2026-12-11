/**
 * Pure parsing for the build time machine (section 40). Frames come from run.sh's 15-second
 * capture (timemachine/frames/index.txt + notes.json); steps are the per-task folders the
 * recorder writes (timemachine/<timestamp>-<task>/meta.json).
 */

export interface Frame {
  /** File name inside timemachine/frames. */
  file: string;
  /** Capture time, ms since epoch. */
  at: number;
  /** Page path the capture followed, e.g. "/library". */
  path: string;
  task: string | null;
  commit: string | null;
  note: string | null;
  phase: number | null;
}

export interface Step {
  /** Folder name inside timemachine/. */
  dir: string;
  at: number;
  task: string;
  phase: number | null;
  commit: string | null;
  summary: string;
  tests: string | null;
  /** Page names with both widths recorded, e.g. "home", "library". */
  pages: string[];
}

const STAMP = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/;

/** `20261211T102201Z...` -> ms since epoch, or null. */
export function parseStamp(name: string): number | null {
  const m = STAMP.exec(name);
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m.map(Number) as number[];
  const t = Date.UTC(y!, mo! - 1, d!, h!, mi!, s!);
  return Number.isNaN(t) ? null : t;
}

/** "P4-12" -> 4, "F-01" -> 11 (finish), anything else -> null. */
export function phaseOf(task: string | null | undefined): number | null {
  if (!task) return null;
  const m = /^P(\d+)-/.exec(task);
  if (m) return Number(m[1]);
  return /^F-/.test(task) ? 11 : null;
}

function pathOf(url: string | undefined): string {
  if (!url) return '/';
  try {
    return new URL(url).pathname || '/';
  } catch {
    return url.startsWith('/') ? url : '/';
  }
}

type Notes = Record<string, { commit?: string; task?: string; note?: string }>;

/**
 * Lines of `timemachine/frames/<file>.png <url>`, joined with notes.json captions. Notes are
 * written per frame for the frames a task produced; frames without a note inherit the task of
 * the next noted frame (the edit they led up to). Sorted by time, duplicates dropped.
 */
export function parseFrames(indexText: string, notes: Notes = {}): Frame[] {
  const seen = new Set<string>();
  const frames: Frame[] = [];
  for (const line of indexText.split('\n')) {
    const [rawFile, url] = line.trim().split(/\s+/);
    if (!rawFile) continue;
    const file = rawFile.split('/').pop()!;
    if (!/\.png$/.test(file) || seen.has(file)) continue;
    const at = parseStamp(file);
    if (at === null) continue;
    seen.add(file);
    const n = notes[file];
    frames.push({
      file,
      at,
      path: pathOf(url),
      task: n?.task ?? null,
      commit: n?.commit ?? null,
      note: n?.note ?? null,
      phase: phaseOf(n?.task),
    });
  }
  frames.sort((a, b) => a.at - b.at);
  let task: string | null = null;
  for (let i = frames.length - 1; i >= 0; i--) {
    const f = frames[i]!;
    if (f.task) task = f.task;
    else if (task) {
      f.task = task;
      f.phase = phaseOf(task);
    }
  }
  return frames;
}

interface Meta {
  recorded_at?: string;
  commit?: string;
  phase?: number;
  task?: string;
  summary?: string;
  tests?: string | { summary?: string } | null;
}

/** A step folder's meta.json plus its file list. Returns null for folders that are not steps. */
export function parseStep(dir: string, meta: Meta, files: string[]): Step | null {
  const at = meta.recorded_at ? Date.parse(meta.recorded_at) : parseStamp(dir);
  const task = meta.task ?? /-([A-Z]+\d*-\d+)$/.exec(dir)?.[1];
  if (!at || Number.isNaN(at) || !task) return null;
  const byPage = new Map<string, number>();
  for (const f of files) {
    const m = /^(.+)-(1440|390)\.webp$/.exec(f);
    if (m) byPage.set(m[1]!, (byPage.get(m[1]!) ?? 0) + 1);
  }
  const tests =
    typeof meta.tests === 'string' ? meta.tests : (meta.tests?.summary ?? null);
  return {
    dir,
    at,
    task,
    phase: meta.phase ?? phaseOf(task),
    commit: meta.commit ?? null,
    summary: meta.summary ?? '',
    tests,
    pages: [...byPage.keys()].sort((a, b) => (a === 'home' ? -1 : b === 'home' ? 1 : a.localeCompare(b))),
  };
}

/** Index of the frame closest in time to `at` (frames sorted by time). */
export function nearestFrame(frames: readonly Frame[], at: number): number {
  let lo = 0;
  let hi = frames.length - 1;
  if (hi < 0) return -1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid]!.at < at) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(frames[lo - 1]!.at - at) <= Math.abs(frames[lo]!.at - at)) return lo - 1;
  return lo;
}

/** Safe media name: one path segment or "<step>/<file>", png or webp only. */
export function isMediaPath(parts: readonly string[]): boolean {
  if (parts.length < 2 || parts.length > 2) return false;
  const [dir, file] = parts as [string, string];
  const okDir = dir === 'frames' || /^\d{8}T\d{6}Z-[A-Za-z0-9-]+$/.test(dir);
  return okDir && /^[A-Za-z0-9_.-]+\.(png|webp)$/.test(file) && !file.startsWith('.');
}
