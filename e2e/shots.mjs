// Usage: node scripts/shots.mjs <outdir> <path> [path...]
// Screenshots each path at 390, 768 and 1440px in light and dark.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const [out, ...paths] = process.argv.slice(2);
const base = process.env.BASE_URL ?? 'http://localhost:3000';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
for (const scheme of ['light', 'dark']) {
  for (const width of [390, 768, 1440]) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme });
    const page = await ctx.newPage();
    for (const p of paths) {
      await page.goto(base + p, { waitUntil: 'networkidle' });
      const name =
        (p === '/' ? 'home' : p.replace(/^\//, '').replace(/\//g, '_')) + `-${width}-${scheme}.png`;
      await page.screenshot({ path: `${out}/${name}`, fullPage: true });
    }
    await ctx.close();
  }
}
await browser.close();
console.log('ok');
