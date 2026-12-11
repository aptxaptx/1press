import { chromium } from '@playwright/test';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 900 } });
for (const u of process.argv.slice(2)) {
  await p.goto(u, { waitUntil: 'networkidle' });
  const r = await p.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('body *')) {
      const b = el.getBoundingClientRect();
      if (b.right > 392 && b.width > 0)
        out.push(
          `${el.tagName}.${el.className?.baseVal ?? el.className} right=${Math.round(b.right)} w=${Math.round(b.width)}`,
        );
    }
    return { sw: document.documentElement.scrollWidth, out: out.slice(0, 12) };
  });
  console.log(u, r.sw, r.out.join('\n  '));
}
await b.close();
