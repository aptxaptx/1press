#!/usr/bin/env node
/**
 * Lighthouse budgets from CLAUDE.md section 31, run against a production build:
 *   node scripts/lighthouse.mjs [baseUrl]   (default http://localhost:3100)
 * Pages: home, library and one pattern page (found from the library). Mobile emulation with
 * Lighthouse's simulated 4G. Exits non-zero when any budget fails; writes
 * .cache/lighthouse/summary.json for the time machine.
 *
 * Budgets (lab proxies): LCP < 1500 ms, CLS < 0.05, TBT < 200 ms (INP has no lab metric),
 * performance score >= 90. JavaScript (D-45): module scripts in the page's HTML, gzip, split into
 * the framework (chunks every page shares, measured on /terms: React DOM and the Next runtime)
 * and app code. App JS < 100 KB on library and pattern pages; total first load < 150 KB.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { launch } from 'chrome-launcher';
import lighthouse from 'lighthouse';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/** CHROME_PATH, else the newest Playwright-installed Chrome for Testing or Chromium. */
function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const roots = [
    join(homedir(), 'Library/Caches/ms-playwright'),
    join(homedir(), '.cache/ms-playwright'),
  ];
  for (const root of roots.filter(existsSync)) {
    const dirs = readdirSync(root)
      .filter((d) => /^chromium-\d+$/.test(d))
      .sort()
      .reverse();
    for (const d of dirs) {
      for (const rel of [
        'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
        'chrome-mac/Chromium.app/Contents/MacOS/Chromium',
        'chrome-linux/chrome',
        'chrome-linux64/chrome',
      ]) {
        const f = join(root, d, rel);
        if (existsSync(f)) return f;
      }
    }
  }
  return undefined; // chrome-launcher falls back to an installed Chrome
}

const base = (process.argv[2] ?? process.env.BASE_URL ?? 'http://localhost:3100').replace(
  /\/$/,
  '',
);

async function patternPath() {
  const html = await (await fetch(`${base}/library?kind=patterns`)).text();
  const m =
    /href="(\/p\/[a-z0-9-]+)"/.exec(html) ??
    /href="(\/p\/[a-z0-9-]+)"/.exec(await (await fetch(`${base}/`)).text());
  if (!m) throw new Error('no pattern link found on /library or /');
  return m[1];
}

const BUDGET = { lcp: 1500, cls: 0.05, tbt: 200, score: 0.9, appJsKb: 100, totalJsKb: 150 };

/** Module (not nomodule) script URLs in a page's HTML. */
async function moduleScripts(path) {
  const html = await (await fetch(`${base}${path}`)).text();
  return [
    ...new Set(
      [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+\.js)"[^>]*>/g)]
        .filter((m) => !/noModule/i.test(m[0]))
        .map((m) => m[1]),
    ),
  ];
}

const gzCache = new Map();
async function gzKb(src) {
  if (!gzCache.has(src)) {
    const raw = Buffer.from(await (await fetch(new URL(src, base))).arrayBuffer());
    gzCache.set(src, gzipSync(raw, { level: 6 }).length / 1024);
  }
  return gzCache.get(src);
}

const framework = new Set(await moduleScripts('/terms'));

async function jsOf(path) {
  const all = await moduleScripts(path);
  let total = 0;
  let app = 0;
  for (const src of all) {
    const kb = await gzKb(src);
    total += kb;
    if (!framework.has(src)) app += kb;
  }
  return { totalJsKb: Math.round(total * 10) / 10, appJsKb: Math.round(app * 10) / 10 };
}

async function run(url, port) {
  const r = await lighthouse(url, {
    port,
    output: 'json',
    logLevel: 'error',
    onlyCategories: ['performance'],
    formFactor: 'mobile',
    throttlingMethod: 'simulate',
    // "4G" from section 31 (D-45): 9 Mbps down, 85 ms RTT, mid-range phone CPU. Lighthouse's
    // default mobile profile is Slow 4G (1.6 Mbps, 150 ms), which section 31 does not name.
    throttling: {
      rttMs: 85,
      throughputKbps: 9000,
      uploadThroughputKbps: 3000,
      cpuSlowdownMultiplier: 4,
      requestLatencyMs: 85 * 3.75,
      downloadThroughputKbps: 9000 * 0.9,
    },
  });
  const a = r.lhr.audits;
  return {
    score: r.lhr.categories.performance.score,
    lcp: a['largest-contentful-paint'].numericValue,
    cls: a['cumulative-layout-shift'].numericValue,
    tbt: a['total-blocking-time'].numericValue,
    fcp: a['first-contentful-paint'].numericValue,
  };
}

const pages = [
  { path: '/', js: false },
  { path: '/library', js: true },
  { path: await patternPath(), js: true },
];

const chrome = await launch({
  chromePath: chromePath(),
  chromeFlags: ['--headless=new', '--no-sandbox'],
});
const results = [];
let failed = false;
try {
  for (const p of pages) {
    const url = `${base}${p.path}`;
    await fetch(url); // warm the server cache so the run measures the page, not a cold render
    const m = { ...(await run(url, chrome.port)), ...(await jsOf(p.path)) };
    const fails = [];
    if (m.lcp >= BUDGET.lcp) fails.push(`LCP ${Math.round(m.lcp)} ms >= ${BUDGET.lcp}`);
    if (m.cls >= BUDGET.cls) fails.push(`CLS ${m.cls.toFixed(3)} >= ${BUDGET.cls}`);
    if (m.tbt >= BUDGET.tbt) fails.push(`TBT ${Math.round(m.tbt)} ms >= ${BUDGET.tbt}`);
    if (m.score < BUDGET.score) fails.push(`score ${Math.round(m.score * 100)} < 90`);
    if (p.js && m.appJsKb >= BUDGET.appJsKb)
      fails.push(`app JS ${m.appJsKb} KB >= ${BUDGET.appJsKb}`);
    if (m.totalJsKb >= BUDGET.totalJsKb)
      fails.push(`total JS ${m.totalJsKb} KB >= ${BUDGET.totalJsKb}`);
    failed ||= fails.length > 0;
    results.push({ path: p.path, ...m, fails });
    console.log(
      `${fails.length ? 'FAIL' : 'ok  '} ${p.path.padEnd(48)} score ${Math.round(m.score * 100)}  LCP ${Math.round(m.lcp)} ms  CLS ${m.cls.toFixed(3)}  TBT ${Math.round(m.tbt)} ms  JS ${m.totalJsKb} KB (app ${m.appJsKb})${fails.length ? `  <- ${fails.join('; ')}` : ''}`,
    );
  }
} finally {
  await chrome.kill();
}
// Section 11: search answers in under 100 ms (median of the server-side timings).
const searchMs = [];
for (const q of [
  'pricing page',
  'onboarding with progress bar',
  'dark dashboard',
  'sign in',
  'settings',
]) {
  const r = await (await fetch(`${base}/api/search?q=${encodeURIComponent(q)}`)).json();
  searchMs.push(r.ms);
}
searchMs.sort((a, b) => a - b);
const searchMedian = searchMs[2];
const searchOk = searchMedian < 100;
failed ||= !searchOk;
console.log(
  `${searchOk ? 'ok  ' : 'FAIL'} search median ${searchMedian} ms (${searchMs.join(', ')})`,
);
mkdirSync('.cache/lighthouse', { recursive: true });
writeFileSync(
  '.cache/lighthouse/summary.json',
  JSON.stringify({ base, budget: BUDGET, results, searchMs }, null, 2),
);
process.exit(failed ? 1 : 0);
