#!/usr/bin/env node
/**
 * Build the unpacked extension into dist/ (or --out <dir>).
 * ONEPRESS_BASE sets the 1press origin (default https://1press.com); the manifest's only host
 * permission is that origin, so a local build (e.g. http://localhost:3000) never reaches 1press.com.
 */
/* global console */
import { Buffer } from 'node:buffer';
import process from 'node:process';
import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { URL, fileURLToPath } from 'node:url';
import { deflateSync, crc32 } from 'node:zlib';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const outArg = args.indexOf('--out');
const out = resolve(root, outArg >= 0 ? args[outArg + 1] : 'dist');

const base = new URL(process.env.ONEPRESS_BASE ?? 'https://1press.com');
if (base.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(base.hostname)) {
  throw new Error('ONEPRESS_BASE must be https, or http on localhost');
}
const origin = base.origin;

await rm(out, { recursive: true, force: true });
await mkdir(join(out, 'icons'), { recursive: true });

await build({
  entryPoints: [join(root, 'src/popup.ts')],
  outfile: join(out, 'popup.js'),
  bundle: true,
  format: 'esm',
  target: 'chrome120',
  legalComments: 'none',
  define: { __ONEPRESS_BASE__: JSON.stringify(origin) },
  logLevel: 'warning',
});

await cp(join(root, 'static/popup.css'), join(out, 'popup.css'));
const html = await readFile(join(root, 'static/popup.html'), 'utf8');
await writeFile(join(out, 'popup.html'), html.replaceAll('https://1press.com', origin));

const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const manifest = JSON.parse(await readFile(join(root, 'static/manifest.json'), 'utf8'));
manifest.version = pkg.version;
manifest.host_permissions = [`${origin}/*`];
manifest.homepage_url = `${origin}/`;
await writeFile(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

for (const size of [16, 32, 48, 128]) await writeFile(join(out, `icons/${size}.png`), icon(size));

console.log(`built ${out} for ${origin}`);

/* ---------- icon: a violet rounded square with a white "1", drawn without image libraries ---------- */

function icon(size) {
  const violet = [0x5b, 0x45, 0xe0];
  const ss = 4; // supersampling per axis
  const inRounded = (x, y, r) => {
    const cx = Math.min(Math.max(x, r), 1 - r);
    const cy = Math.min(Math.max(y, r), 1 - r);
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  };
  const inRect = (x, y, x0, y0, x1, y1) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  // The "1": a stem, a base and a flag sloping down to the left from the top of the stem.
  const flagTop = (x) => 0.22 + (0.47 - x) * (0.12 / 0.14);
  const inGlyph = (x, y) =>
    inRect(x, y, 0.47, 0.22, 0.6, 0.78) ||
    inRect(x, y, 0.33, 0.67, 0.74, 0.78) ||
    (x >= 0.33 && x < 0.47 && y >= flagTop(x) && y <= flagTop(x) + 0.11);
  const rows = [];
  for (let py = 0; py < size; py++) {
    const row = Buffer.alloc(1 + size * 4);
    for (let px = 0; px < size; px++) {
      let bg = 0;
      let fg = 0;
      for (let sy = 0; sy < ss; sy++)
        for (let sx = 0; sx < ss; sx++) {
          const x = (px + (sx + 0.5) / ss) / size;
          const y = (py + (sy + 0.5) / ss) / size;
          if (inRounded(x, y, 0.22)) {
            bg++;
            if (inGlyph(x, y)) fg++;
          }
        }
      const n = ss * ss;
      const a = bg / n;
      const w = bg ? fg / bg : 0;
      const o = 1 + px * 4;
      for (let c = 0; c < 3; c++) row[o + c] = Math.round(violet[c] * (1 - w) + 255 * w);
      row[o + 3] = Math.round(a * 255);
    }
    rows.push(row);
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
