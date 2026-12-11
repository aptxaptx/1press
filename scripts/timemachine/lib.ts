/** Pure helpers for the build time machine (CLAUDE.md section 40). */

export const WIDTHS = [1440, 390] as const;
export const KEY_PAGES = ['/', '/library', '<pattern>', '/press', '/systems'] as const;

export type Shot = { page: string; width: number; file: string };
export type Skipped = { page: string; reason: string };

export type MetaInput = {
  taskId: string;
  summary: string;
  commit: string;
  files: string[];
  shots: Shot[];
  skipped: Skipped[];
  tests?: string | null;
  lighthouse?: Record<string, number> | null;
  tasteScore?: number | null;
  previewUrl?: string | null;
  recordedAt: Date;
};

export type Meta = {
  version: 1;
  recorded_at: string;
  commit: string;
  phase: number | null;
  task: string;
  summary: string;
  files_touched: string[];
  screenshots: Shot[];
  skipped: Skipped[];
  tests: string | null;
  lighthouse: Record<string, number> | null;
  taste_score: number | null;
  preview_url: string | null;
};

/** Compact UTC stamp, the same shape run.sh uses for frames: 20261211T131651Z. */
export function stamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** Task ids look like P1-03, P10-02 or F-01; phase is the number after P. */
export function phaseOf(taskId: string): number | null {
  const m = /^P(\d+)-/i.exec(taskId.trim());
  return m ? Number(m[1]) : null;
}

export function stepDirName(d: Date, taskId: string): string {
  const id = taskId.trim().replace(/[^A-Za-z0-9-]/g, '');
  if (!id) throw new Error('task id required');
  return `${stamp(d)}-${id}`;
}

/** File-safe name for a page path: / -> home, /a/linear -> a_linear. */
export function pageName(p: string): string {
  const clean = p.split(/[?#]/)[0]!.replace(/^\/+|\/+$/g, '');
  return clean ? clean.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'page' : 'home';
}

/** Key pages first, then changed pages, without duplicates. */
export function pagesToShoot(keyPages: string[], changed: string[]): string[] {
  const out: string[] = [];
  for (const p of [...keyPages, ...changed]) {
    const v = p.trim();
    if (v && !out.includes(v)) out.push(v);
  }
  return out;
}

/** Map changed source files to the routes they render, for app router pages we can address. */
export function routesFromFiles(files: string[]): string[] {
  const routes: string[] = [];
  for (const f of files) {
    const m = /^apps\/web\/app\/(.*)page\.tsx$/.exec(f);
    if (!m) continue;
    const segs = m[1]!.split('/').filter(Boolean);
    if (segs.some((s) => s.startsWith('[') || s.startsWith('_') || s.startsWith('@'))) continue;
    const route = '/' + segs.filter((s) => !/^\(.*\)$/.test(s)).join('/');
    if (!routes.includes(route)) routes.push(route);
  }
  return routes;
}

export function buildMeta(i: MetaInput): Meta {
  if (!i.summary.trim()) throw new Error('summary required');
  return {
    version: 1,
    recorded_at: i.recordedAt.toISOString(),
    commit: i.commit,
    phase: phaseOf(i.taskId),
    task: i.taskId,
    summary: i.summary.trim(),
    files_touched: [...new Set(i.files)].sort(),
    screenshots: i.shots,
    skipped: i.skipped,
    tests: i.tests ?? null,
    lighthouse: i.lighthouse ?? null,
    taste_score: i.tasteScore ?? null,
    preview_url: i.previewUrl ?? null,
  };
}

export type FrameNote = { commit: string; task: string; note: string };
export type Notes = Record<string, FrameNote>;

/** Frame file names from index.txt ("timemachine/frames/<stamp>.png <url>" per line). */
export function framesFromIndex(index: string): string[] {
  return index
    .split('\n')
    .map((l) => l.trim().split(/\s+/)[0] ?? '')
    .filter((f) => /\.png$/.test(f))
    .map((f) => f.split('/').pop()!);
}

/**
 * Tag every frame not yet captioned with this task's commit and note.
 * Frames already captioned by an earlier task keep their caption.
 */
export function mergeNotes(existing: Notes, frames: string[], entry: FrameNote): Notes {
  const out: Notes = { ...existing };
  for (const f of frames) if (!out[f]) out[f] = entry;
  return out;
}
