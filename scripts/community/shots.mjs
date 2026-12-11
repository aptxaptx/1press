// Screenshot lane pages at 390, 768 and 1440 in light and dark (CLAUDE.md section 36 step 5).
// Usage: node scripts/community/shots.mjs /u/mira /creators ... (BASE defaults to http://localhost:3005)
import { chromium } from '../../e2e/node_modules/@playwright/test/index.mjs';
import { mkdirSync } from 'node:fs';

const base = process.env.BASE || 'http://localhost:3005';
const out = process.env.OUT || '.cache/shots';
const widths = (process.env.WIDTHS || '390,768,1440').split(',').map(Number);
const themes = (process.env.THEMES || 'light,dark').split(',');
const cookie = process.env.SESSION_COOKIE;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
for (const path of process.argv.slice(2)) {
  for (const theme of themes) {
    for (const w of widths) {
      const ctx = await browser.newContext({
        viewport: { width: w, height: 900 },
        colorScheme: theme,
      });
      if (cookie) await ctx.addCookies([{ name: 'op_lane_session', value: cookie, url: base }]);
      const page = await ctx.newPage();
      const res = await page.goto(base + path, { waitUntil: 'networkidle' });
      const file = `${out}/${path.replace(/[^a-z0-9]+/gi, '_')}_${w}_${theme}.png`;
      await page.screenshot({ path: file, fullPage: true });
      console.log(res?.status(), file);
      await ctx.close();
    }
  }
}
await browser.close();
