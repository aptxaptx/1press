/** Offline renderer for benchmark HTML: no network, fixed viewport, WebP via sharp. */
import { chromium, type Browser } from 'playwright';
import sharp from 'sharp';
import { putFile } from '../press/storage';
import type { Renderer } from './runner';

let browser: Browser | null = null;

export async function closeRenderer() {
  await browser?.close();
  browser = null;
}

export const renderHtml: Renderer = async (html, { width, height, key }) => {
  browser ??= await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width, height },
    javaScriptEnabled: false,
    serviceWorkers: 'block',
  });
  try {
    await ctx.route('**/*', (route) =>
      route.request().url().startsWith('data:') ? route.continue() : route.abort(),
    );
    const page = await ctx.newPage();
    await page.setContent(html, { waitUntil: 'load', timeout: 15_000 });
    const full = await page.evaluate(() => document.documentElement.scrollHeight);
    const png = await page.screenshot({
      clip: {
        x: 0,
        y: 0,
        width,
        height: Math.min(Math.max(full, height), width < 500 ? 2400 : 3600),
      },
    });
    return putFile(key, await sharp(png).webp({ quality: 85 }).toBuffer());
  } finally {
    await ctx.close();
  }
};
