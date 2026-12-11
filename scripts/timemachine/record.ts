/**
 * Record one time machine step (CLAUDE.md section 40).
 *
 *   pnpm timemachine:record --task P1-03 --summary "What changed and why." \
 *     [--pages /about,/terms] [--tests "self-check: 0 failing"] [--lighthouse file.json] [--taste 4.2]
 *
 * Screenshots the key pages plus changed pages at 1440 and 390px as WebP into
 * timemachine/<stamp>-<task>/, writes meta.json, and captions new frames in
 * timemachine/frames/notes.json. Pages that fail to load are recorded as skipped.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Page } from '@playwright/test';
import sharp from 'sharp';
import {
  buildMeta,
  framesFromIndex,
  KEY_PAGES,
  mergeNotes,
  pageName,
  pagesToShoot,
  routesFromFiles,
  stepDirName,
  WIDTHS,
  type Meta,
  type Notes,
  type Shot,
  type Skipped,
} from './lib';

const ROOT = path.resolve(import.meta.dirname, '../..');
const TM = path.join(ROOT, 'timemachine');
const git = (...args: string[]) =>
  execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();

const { values } = parseArgs({
  options: {
    task: { type: 'string' },
    summary: { type: 'string' },
    pages: { type: 'string', default: '' },
    tests: { type: 'string' },
    lighthouse: { type: 'string' },
    taste: { type: 'string' },
    base: { type: 'string', default: process.env.BASE_URL ?? 'http://localhost:3000' },
  },
});
if (!values.task || !values.summary) {
  console.error('usage: record.ts --task P1-03 --summary "..." [--pages /a,/b]');
  process.exit(2);
}
const base = values.base!.replace(/\/$/, '');

function lastStep(): Meta | null {
  if (!existsSync(TM)) return null;
  const dirs = readdirSync(TM)
    .filter((d) => /^\d{8}T\d{6}Z-/.test(d) && existsSync(path.join(TM, d, 'meta.json')))
    .sort();
  const last = dirs.at(-1);
  return last ? (JSON.parse(readFileSync(path.join(TM, last, 'meta.json'), 'utf8')) as Meta) : null;
}

function filesSince(prev: Meta | null): string[] {
  try {
    if (prev?.commit) return git('diff', '--name-only', `${prev.commit}..HEAD`).split('\n').filter(Boolean);
  } catch {
    /* previous commit not in history: fall back to HEAD */
  }
  return git('show', '--name-only', '--format=', 'HEAD').split('\n').filter(Boolean);
}

/** The first pattern linked from the library, so the pattern key page follows real data. */
async function findPattern(page: Page): Promise<string | null> {
  try {
    const res = await page.goto(`${base}/library`, { waitUntil: 'domcontentloaded', timeout: 20000 });
    if (!res?.ok()) return null;
    const href = await page.locator('a[href^="/p/"]').first().getAttribute('href', { timeout: 3000 });
    return href;
  } catch {
    return null;
  }
}

const recordedAt = new Date();
const prev = lastStep();
const commit = git('rev-parse', '--short', 'HEAD');
const files = filesSince(prev);
const dirName = stepDirName(recordedAt, values.task);
const dir = path.join(TM, dirName);
mkdirSync(dir, { recursive: true });

const shots: Shot[] = [];
const skipped: Skipped[] = [];
const browser = await chromium.launch();
try {
  const probe = await browser.newPage();
  const pattern = await findPattern(probe);
  await probe.close();
  const keys = KEY_PAGES.flatMap((p) => (p === '<pattern>' ? (pattern ? [pattern] : []) : [p]));
  if (!pattern) skipped.push({ page: '<pattern>', reason: 'no pattern linked from /library yet' });
  const extra = values.pages!.split(',').concat(routesFromFiles(files));
  const pages = pagesToShoot(keys, extra);

  for (const width of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    for (const p of pages) {
      try {
        const res = await page.goto(base + p, { waitUntil: 'networkidle', timeout: 30000 });
        const status = res?.status() ?? 0;
        if (status >= 400 || status === 0) {
          if (!skipped.some((s) => s.page === p)) skipped.push({ page: p, reason: `HTTP ${status}` });
          continue;
        }
        const png = await page.screenshot({ fullPage: true });
        const file = `${pageName(p)}-${width}.webp`;
        await sharp(png, { limitInputPixels: false }).webp({ quality: 78 }).toFile(path.join(dir, file));
        shots.push({ page: p, width, file });
      } catch (e) {
        if (!skipped.some((s) => s.page === p))
          skipped.push({ page: p, reason: (e as Error).message.split('\n')[0]!.slice(0, 160) });
      }
    }
    await ctx.close();
  }
} finally {
  await browser.close();
}

const lighthouse = values.lighthouse
  ? (JSON.parse(readFileSync(values.lighthouse, 'utf8')) as Record<string, number>)
  : null;
const liveMd = path.join(ROOT, 'docs/LIVE.md');
const previewUrl =
  process.env.PREVIEW_URL ??
  (existsSync(liveMd) ? (/https?:\/\/\S+/.exec(readFileSync(liveMd, 'utf8'))?.[0] ?? null) : null);

const meta = buildMeta({
  taskId: values.task,
  summary: values.summary!,
  commit,
  files,
  shots,
  skipped,
  tests: values.tests ?? null,
  lighthouse,
  tasteScore: values.taste ? Number(values.taste) : null,
  previewUrl,
  recordedAt,
});
writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2) + '\n');

// Caption every uncaptioned frame with this task (frames between the last step and now).
const framesDir = path.join(TM, 'frames');
const indexFile = path.join(framesDir, 'index.txt');
if (existsSync(indexFile)) {
  const notesFile = path.join(framesDir, 'notes.json');
  const existing: Notes = existsSync(notesFile) ? JSON.parse(readFileSync(notesFile, 'utf8')) : {};
  const note = values.summary!.split(/(?<=\.)\s/)[0]!.trim();
  const notes = mergeNotes(existing, framesFromIndex(readFileSync(indexFile, 'utf8')), {
    commit,
    task: values.task,
    note,
  });
  writeFileSync(notesFile, JSON.stringify(notes, null, 2) + '\n');
}

console.log(`timemachine: ${path.relative(ROOT, dir)} (${shots.length} shots, ${skipped.length} skipped)`);
