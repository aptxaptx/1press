import { test, expect } from '@playwright/test';
import { validateJsonLd } from '../../apps/web/lib/seo/jsonld';

/** P5-03: every page type's JSON-LD is valid, typed as expected and uses absolute URLs. */
const EXPECT: [RegExp, string[]][] = [
  [/^\/p\//, ['CreativeWork', 'BreadcrumbList']],
  [/^\/screens\//, ['ImageObject', 'BreadcrumbList']],
  [/^\/a\//, ['SoftwareApplication', 'BreadcrumbList']],
  [/^\/(examples|ui-elements|flows\/type)\//, ['CollectionPage', 'BreadcrumbList']],
  [/^\/weekly\/.+/, ['Article']],
  [/^\/learn\/[^/]+\/[^/]+/, ['Article']],
  [/^\/@/, ['Person']],
];

test('JSON-LD validates on a sample of every sitemap', async ({ request }) => {
  test.setTimeout(300_000);
  const index = await (await request.get('/sitemap.xml')).text();
  const maps = [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);
  const paths: string[] = [];
  for (const map of maps) {
    const xml = await (await request.get(map)).text();
    const all = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);
    paths.push(...(map.endsWith('pages.xml') ? all : all.slice(0, 4)));
  }
  const problems: string[] = [];
  const seenTypes = new Set<string>();
  for (const path of paths.filter((p) => !/\/e2e-[a-z0-9]+-example\b/.test(p))) {
    const html = await (await request.get(path)).text();
    const scripts = [
      ...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
    ].map((m) => m[1]!);
    const types = new Set<string>();
    for (const s of scripts) {
      problems.push(...validateJsonLd(s, path));
      try {
        const d = JSON.parse(s);
        for (const n of Array.isArray(d) ? d : [d]) if (n?.['@type']) types.add(n['@type']);
      } catch {
        // reported by validateJsonLd
      }
    }
    for (const t of types) seenTypes.add(t);
    for (const [re, want] of EXPECT)
      if (re.test(path))
        for (const w of want) if (!types.has(w)) problems.push(`${path}: expected ${w} JSON-LD`);
  }
  expect(problems).toEqual([]);
  expect(seenTypes.has('FAQPage')).toBe(false);
});
