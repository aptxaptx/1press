import { chromium } from '@playwright/test';
const [, , handle, out, ...paths] = process.argv;
const b = await chromium.launch();
for (const [w, scheme] of [
  [1440, 'light'],
  [390, 'dark'],
]) {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 }, colorScheme: scheme });
  await ctx.addInitScript((s) => {
    try {
      localStorage.setItem('theme', s);
    } catch {}
  }, scheme);
  const p = await ctx.newPage();
  await p.goto('http://localhost:3000/signin');
  if (handle !== '-') {
    await p.getByLabel('Email').fill(handle);
    await p.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await p.getByTestId('dev-magic-link').click();
    await p.waitForURL('**/me');
  }
  for (const path of paths) {
    await p.goto(`http://localhost:3000${path}`, { waitUntil: 'networkidle' });
    await p.screenshot({
      path: `${out}/${path.replace(/\//g, '_')}-${w}-${scheme}.png`,
      fullPage: true,
    });
  }
  await ctx.close();
}
await b.close();
