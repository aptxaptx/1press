import { test, expect } from '@playwright/test';

/**
 * P1-33: crawl the sitemap. Every listed page answers 200, is indexable, and has a unique title,
 * a description and a canonical pointing at itself. Private paths are disallowed and noindex.
 */
test('sitemap pages have unique titles, descriptions and self canonicals', async ({ request }) => {
  test.setTimeout(400_000);
  const index = await (await request.get('/sitemap.xml')).text();
  const maps = [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);
  expect(maps.length).toBe(5);
  const urls: string[] = [];
  for (const map of maps) {
    const res = await request.get(map);
    expect(res.status(), map).toBe(200);
    const xml = await res.text();
    urls.push(...[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname));
    for (const m of xml.matchAll(/<image:loc>([^<]+)<\/image:loc>/g))
      expect(m[1], `${map} image`).toMatch(/^https?:\/\//);
  }
  expect(urls.length).toBeGreaterThan(100);
  // Every page is listed once, in one sitemap.
  expect(urls.length).toBe(new Set(urls).size);

  const titles = new Map<string, string>();
  const problems: string[] = [];
  // Skip apps the parallel curate test creates and deletes during this crawl.
  for (const path of urls.filter((u) => !/\/e2e-[a-z0-9]+-example\b/.test(u))) {
    const res = await request.get(path);
    if (res.status() !== 200) {
      problems.push(`${path}: HTTP ${res.status()}`);
      continue;
    }
    const html = await res.text();
    const title = /<title>([^<]*)<\/title>/.exec(html)?.[1]?.trim() ?? '';
    const description = /<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? '';
    const canonical = /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1];
    if (!title) problems.push(`${path}: no title`);
    else if (titles.has(title)) problems.push(`${path}: title also on ${titles.get(title)}`);
    else titles.set(title, path);
    if (description.length < 30) problems.push(`${path}: description missing or thin`);
    if (!canonical || new URL(canonical).pathname !== path)
      problems.push(`${path}: canonical ${canonical ?? 'missing'}`);
    if (/<meta name="robots" content="[^"]*noindex/.test(html))
      problems.push(`${path}: in sitemap but noindex`);
  }
  expect(problems).toEqual([]);
});

test('robots.txt blocks private areas, and those pages say noindex', async ({ request, page }) => {
  const robots = await (await request.get('/robots.txt')).text();
  for (const p of ['/me', '/curate', '/admin', '/api']) expect(robots).toContain(`Disallow: ${p}`);
  expect(robots).toMatch(/Sitemap: .+\/sitemap\.xml/);

  for (const p of ['/signin', '/library?q=pricing']) {
    await page.goto(p);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  }
});

test('filtered and sorted library views are noindex and point at their hub', async ({ page }) => {
  const cases: [string, string][] = [
    ['/library?type=pricing&sort=new', '/examples/pricing'],
    ['/library?element=hero', '/ui-elements/hero'],
    ['/library?flow=sign-up', '/flows/type/sign-up'],
    ['/library?type=pricing&element=hero', '/library'],
  ];
  for (const [url, hub] of cases) {
    await page.goto(url);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(new URL(canonical!).pathname, url).toBe(hub);
  }
});

test('screen variants canonicalize to the light, widest capture', async ({ page, request }) => {
  const xml = await (await request.get('/sitemap/screens.xml')).text();
  const first = new URL(/<loc>([^<]+)<\/loc>/.exec(xml)![1]!).pathname;
  await page.goto(first);
  const dark = page.locator('a[href^="/screens/"]').filter({ hasText: /dark/i }).first();
  test.skip((await dark.count()) === 0, 'no dark variant captured for this page');
  await page.goto((await dark.getAttribute('href'))!);
  const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
  expect(new URL(canonical!).pathname).toBe(first);
});
