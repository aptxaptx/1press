/**
 * Builds packages/tools/data/icons-<set>.json from the installed icon packages.
 * Run from packages/tools: npx tsx scripts/build-icons.ts
 *
 * Each file is an array of { n: name, t: tags, s: inner SVG markup, v: viewBox }.
 * Markup is minified and the outer <svg> is stripped; presentation attributes that the
 * renderer sets on the root (stroke, fill, linecap, linejoin) are removed from children.
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

interface Entry {
  n: string;
  t: string[];
  s: string;
  v: string;
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const nm = join(root, 'node_modules');
const out = join(root, 'data');
/** Cap per set, so each JSON stays commit-sized. */
const MAX_BYTES = 1_500_000;
const CAP = 600;
const MAX_TAGS = 6;

function parseSvg(raw: string): { inner: string; viewBox: string } {
  const noComments = raw.replace(/<!--[\s\S]*?-->/g, '');
  const open = /<svg\b[^>]*>/i.exec(noComments);
  if (!open) throw new Error('no <svg> root');
  const viewBox = /viewBox="([^"]+)"/i.exec(open[0])?.[1] ?? '0 0 24 24';
  const start = open.index + open[0].length;
  const end = noComments.lastIndexOf('</svg>');
  const inner = noComments
    .slice(start, end)
    // Paint lives on the root at render time; keep only fill="none" (it matters inside filled sets).
    .replace(
      /\s+(stroke-linecap|stroke-linejoin|stroke-width|stroke|fill)="([^"]*)"/g,
      (m, attr: string, value: string) => (attr === 'fill' && value === 'none' ? m : ''),
    )
    .replace(/\s*\n\s*/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s*\/>/g, '/>')
    .replace(/>\s+</g, '><')
    .trim();
  return { inner, viewBox };
}

function nameTags(name: string): string[] {
  return name.split('-').filter((w) => w.length > 1 && !/^\d+$/.test(w));
}

function cap(entries: Entry[], priority?: (e: Entry) => number): Entry[] {
  const size = Buffer.byteLength(JSON.stringify(entries));
  if (size <= MAX_BYTES) return entries;
  const ranked = priority ? [...entries].sort((a, b) => priority(b) - priority(a)) : entries;
  return ranked.slice(0, CAP).sort((a, b) => a.n.localeCompare(b.n));
}

function lucide(): Entry[] {
  const dir = join(nm, 'lucide-static', 'icons');
  const tags = JSON.parse(readFileSync(join(nm, 'lucide-static', 'tags.json'), 'utf8')) as Record<
    string,
    string[]
  >;
  const entries = readdirSync(dir)
    .filter((f) => f.endsWith('.svg'))
    .sort()
    .map((f) => {
      const n = f.replace(/\.svg$/, '');
      const { inner, viewBox } = parseSvg(readFileSync(join(dir, f), 'utf8'));
      return { n, t: (tags[n] ?? nameTags(n)).slice(0, MAX_TAGS), s: inner, v: viewBox };
    });
  // When capping, prefer well-tagged icons with short names (the common ones).
  return cap(entries, (e) => (tags[e.n]?.length ?? 0) - e.n.split('-').length * 3);
}

async function phosphor(): Promise<Entry[]> {
  const dir = join(nm, '@phosphor-icons', 'core', 'assets', 'regular');
  const mod = (await import('@phosphor-icons/core')) as unknown as {
    icons: readonly { name: string; tags: readonly string[] }[];
  };
  const meta = new Map(mod.icons.map((i) => [i.name, i.tags.filter((t) => !t.startsWith('*'))]));
  const entries = readdirSync(dir)
    .filter((f) => f.endsWith('.svg'))
    .sort()
    .map((f) => {
      const n = f.replace(/\.svg$/, '');
      const { inner, viewBox } = parseSvg(readFileSync(join(dir, f), 'utf8'));
      return { n, t: (meta.get(n) ?? nameTags(n)).slice(0, MAX_TAGS), s: inner, v: viewBox };
    });
  return cap(entries, (e) => -e.n.split('-').length);
}

function heroicons(): Entry[] {
  const dir = join(nm, 'heroicons', '24', 'outline');
  const entries = readdirSync(dir)
    .filter((f) => f.endsWith('.svg'))
    .sort()
    .map((f) => {
      const n = f.replace(/\.svg$/, '');
      const { inner, viewBox } = parseSvg(readFileSync(join(dir, f), 'utf8'));
      return { n, t: nameTags(n), s: inner, v: viewBox };
    });
  return cap(entries);
}

async function main(): Promise<void> {
  if (!existsSync(out)) mkdirSync(out, { recursive: true });
  const sets: [string, Entry[]][] = [
    ['lucide', lucide()],
    ['phosphor', await phosphor()],
    ['heroicons', heroicons()],
  ];
  for (const [id, entries] of sets) {
    const json = JSON.stringify(entries);
    writeFileSync(join(out, `icons-${id}.json`), json);
    console.log(
      `icons-${id}.json: ${entries.length} icons, ${(Buffer.byteLength(json) / 1024).toFixed(0)} KB`,
    );
  }
}

void main();
