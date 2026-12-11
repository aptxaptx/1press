import { test, expect } from '@playwright/test';

/** P5-07: every indexable page (every sitemap URL) is reachable within 3 clicks of the home page. */
const SKIP = /^\/(me|curate|admin|api|auth|studio|oauth|timemachine|signin|media|_next)(\/|$)/;

function links(html: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/href="(\/[^"#?]*)(?:[?#][^"]*)?"/g)) {
    const p = m[1]!.replace(/\/$/, '') || '/';
    if (!SKIP.test(p) && !/\.(png|webp|jpg|svg|xml|txt|json|ico)$/.test(p)) out.add(p);
  }
  return [...out];
}

test('every sitemap URL is within 3 clicks of home', async ({ request }) => {
  test.setTimeout(600_000);
  const depth = new Map<string, number>([['/', 0]]);
  let frontier = ['/'];
  for (let d = 1; d <= 3; d++) {
    const next: string[] = [];
    for (const path of frontier) {
      const res = await request.get(path);
      if (!res.ok() || !(res.headers()['content-type'] ?? '').includes('text/html')) continue;
      for (const l of links(await res.text()))
        if (!depth.has(l)) {
          depth.set(l, d);
          next.push(l);
        }
    }
    frontier = d < 3 ? next : [];
  }

  const index = await (await request.get('/sitemap.xml')).text();
  const orphans: string[] = [];
  for (const m of index.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const xml = await (await request.get(new URL(m[1]!).pathname)).text();
    for (const u of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
      const p = new URL(u[1]!).pathname.replace(/\/$/, '') || '/';
      if (/\/e2e-[a-z0-9]+-example\b/.test(p)) continue;
      if (!depth.has(decodeURIComponent(p)) && !depth.has(p)) orphans.push(p);
    }
  }
  expect(orphans).toEqual([]);
});
