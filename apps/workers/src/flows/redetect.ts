/**
 * `pnpm flows:redetect` (P4-12): rebuild every app's flows from its current captures without
 * recapturing. Links come from the page sample saved at capture (sample.json, D-engine-23) or,
 * for older captures, from the page HTML fetched once through safeFetch with robots respected.
 * Stale flows of the app (a template that no longer matches, or a renamed flow type) are removed.
 */
import type { Sql } from '@1press/db';
import { sampleKey } from '../gold/eval';
import { HostRateLimiter } from '../net/rate-limit';
import { safeFetch } from '../net/safe-fetch';
import { norm, MAX_FLOWS_PER_APP } from '../pipeline/explore';
import { upsertFlow } from '../pipeline/publish';
import { keyForUrl } from '../recrawl/recrawl';
import type { Storage } from '../storage';
import { detectFlows, flowPageType, type DetectedFlow, type FlowPage } from './detect';

const HREF = /<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;

/** Absolute http(s) links of an HTML page, without hash or query, in document order, unique. */
export function extractLinks(html: string, base: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(HREF)) {
    const raw = (m[1] ?? m[2] ?? m[3] ?? '').replace(/&amp;/g, '&').trim();
    if (!raw || /^(#|mailto:|tel:|javascript:)/i.test(raw)) continue;
    try {
      const u = new URL(raw, base);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') continue;
      out.add(norm(u.href));
    } catch {
      // ignore malformed hrefs
    }
  }
  return [...out];
}

export interface CapturedPage {
  screenId: string;
  pageUrl: string;
  screenType: string;
  imageUrl: string;
}

/** Flows for one app from its pages and their links; returns flows with screen ids in order. */
export function planAppFlows(
  pages: (CapturedPage & { links: string[] })[],
): (DetectedFlow & { screenIds: string[] })[] {
  const idByUrl = new Map(pages.map((p) => [norm(p.pageUrl), p.screenId]));
  const graph: FlowPage[] = pages.map((p) => ({
    url: norm(p.pageUrl),
    pageType: flowPageType(p.pageUrl, p.screenType),
    links: p.links,
  }));
  return detectFlows(graph, { maxFlows: MAX_FLOWS_PER_APP }).map((f) => ({
    ...f,
    screenIds: f.urls.map((u) => idByUrl.get(u)!).filter(Boolean),
  }));
}

export const flowSlug = (appSlug: string, f: { flowType: string; name: string }) =>
  `${appSlug}-${f.flowType}-${f.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}`;

export interface RedetectDeps {
  storage: Storage;
  /** Fetch page HTML (default safeFetch with robots on). */
  fetchHtml?: (url: string) => Promise<string>;
  log?: (m: string) => void;
}

/** Desktop render per current page: 1440 wide, light preferred. */
async function currentPages(sql: Sql, appId: string): Promise<CapturedPage[]> {
  return sql<CapturedPage[]>`
    select distinct on (page_url) id as "screenId", page_url as "pageUrl",
      coalesce(screen_type, 'other') as "screenType", image_url as "imageUrl"
    from public.screens
    where app_id = ${appId} and superseded_at is null and status = 'published'
      and viewport = 1440 and page_url is not null
    order by page_url, (theme = 'light') desc, captured_at desc`;
}

export async function redetectApp(
  sql: Sql,
  app: { id: string; slug: string },
  deps: RedetectDeps,
): Promise<{ flows: number; removed: number; fetched: number }> {
  const limiter = new HostRateLimiter({ gapMs: 1000 });
  const fetchHtml =
    deps.fetchHtml ??
    (async (u: string) => {
      await limiter.wait(new URL(u).hostname);
      const r = await safeFetch(u, { robots: true, accept: 'text/html', maxBytes: 4_000_000 });
      return r.status < 400 && r.contentType.includes('html') ? r.text() : '';
    });
  const pages = await currentPages(sql, app.id);
  let fetched = 0;
  const withLinks = [];
  for (const p of pages) {
    let links: string[] | null = null;
    const key = keyForUrl(deps.storage, p.imageUrl);
    if (key) {
      const saved = await deps.storage.get(sampleKey(key)).catch(() => null);
      if (saved) {
        const j = JSON.parse(saved.toString('utf8')) as { links?: { href: string }[] };
        if (j.links) links = [...new Set(j.links.map((l) => safeNorm(l.href)).filter(isStr))];
      }
    }
    if (!links) {
      try {
        links = extractLinks(await fetchHtml(p.pageUrl), p.pageUrl);
        fetched++;
      } catch (e) {
        deps.log?.(`${app.slug}: links for ${p.pageUrl} failed: ${(e as Error).message}`);
        links = [];
      }
    }
    withLinks.push({ ...p, links });
  }
  const flows = planAppFlows(withLinks).filter((f) => f.screenIds.length >= 2);
  const keep: string[] = [];
  for (const f of flows) {
    const slug = flowSlug(app.slug, f);
    keep.push(slug);
    await upsertFlow(sql, {
      appId: app.id,
      slug,
      name: f.name,
      flowType: f.flowType,
      screenIds: f.screenIds,
      stepNotes: f.stepNotes,
    });
  }
  // Seed flows (from the app list) are kept when nothing was detected, as explore does.
  const removed = flows.length
    ? await sql`delete from public.flows where app_id = ${app.id} and not (slug = any(${keep}::text[])) returning id`
    : [];
  return { flows: flows.length, removed: removed.length, fetched };
}

function safeNorm(u: string): string | null {
  try {
    return norm(u);
  } catch {
    return null;
  }
}
const isStr = (x: string | null): x is string => !!x;
