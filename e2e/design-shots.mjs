// Design lane: node e2e/design-shots.mjs <outdir> <path> [path...]
// Screenshots each path at 1440 and 390 in light and dark (viewport-height crops plus full page).
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const [out, ...paths] = process.argv.slice(2);
const base = process.env.BASE_URL ?? 'http://localhost:3006';
const full = process.env.FULL === '1';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
for (const scheme of ['light', 'dark']) {
  for (const width of [1440, 390]) {
    const ctx = await browser.newContext({
      viewport: { width, height: width > 800 ? 900 : 844 },
      colorScheme: scheme,
      deviceScaleFactor: 1,
    });
    // Dark is opt-in (section 43a): store the theme the way ThemeToggle does.
    await ctx.addCookies([{ name: 'op-theme', value: scheme, url: base }]);
    await ctx.addInitScript((t) => {
      try {
        localStorage.setItem('op-theme', t);
      } catch {}
    }, scheme);
    const page = await ctx.newPage();
    for (const p of paths) {
      try {
        await page.goto(base + p, { waitUntil: 'networkidle', timeout: 60000 });
      } catch (e) {
        console.log('timeout', p);
      }
      await page.waitForTimeout(300);
      const name =
        (p === '/' ? 'home' : p.replace(/^\//, '').replace(/[/?=&@.]/g, '_')) +
        `-${width}-${scheme}.png`;
      await page.screenshot({ path: `${out}/${name}`, fullPage: full });
    }
    await ctx.close();
  }
}
await browser.close();
console.log('ok');
