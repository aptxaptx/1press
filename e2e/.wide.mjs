import { chromium } from '@playwright/test';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 900 } });
await p.goto(process.argv[2], { waitUntil: 'networkidle' });
const out = await p.evaluate(() => {
  const vw = document.documentElement.clientWidth;
  const res = [];
  for (const el of document.querySelectorAll('main *')) {
    const r = el.getBoundingClientRect();
    if (r.width > vw + 1) {
      const parentWide =
        el.parentElement && el.parentElement.getBoundingClientRect().width > vw + 1;
      if (!parentWide)
        res.push(
          `${el.tagName}.${el.className} w=${Math.round(r.width)} display=${getComputedStyle(el).display}`,
        );
    }
  }
  return { vw, sw: document.documentElement.scrollWidth, res: res.slice(0, 8) };
});
console.log(JSON.stringify(out, null, 1));
await b.close();
