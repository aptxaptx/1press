import { db, type Sql } from '@1press/db';
import { queue, type Handler } from '../queue';
import { dueApps, recrawlApp } from '../recrawl/recrawl';
import { SEED_APPS } from '../seed/apps';
import { exploreApp, type ExploreApp } from './explore';
import { notifyRevalidate } from '@1press/db/revalidate';

/**
 * Job handler registry: kind -> handler. Only kinds listed here are claimed by `pnpm worker`.
 * - explore: map, capture, analyze, score and publish one app (payload: the app).
 * - recrawl: the same for an app already in the library, plus Redesign watch (payload: { slug }).
 * - recrawl-schedule: enqueue a recrawl for every app past its cadence (run daily).
 */

export interface ExploreJob {
  app: ExploreApp;
  maxPages?: number;
  videoPages?: number;
  /** explorer_candidates row to mark captured. */
  candidateId?: string;
}

/** Policy skips are not capture failures: robots, off-site redirects, duplicates, missing pages. */
export const POLICY_SKIP =
  /^(robots|redirected off-site|duplicate after redirect|near-duplicate|HTTP 40[0-9]|HTTP 410|Blocked URL)/;

export function pageOutcomes(pages: { ok: boolean; error?: string }[]): {
  ok: number;
  skipped: number;
  failed: number;
  errors: string[];
  skipReasons: Record<string, number>;
} {
  const out = {
    ok: 0,
    skipped: 0,
    failed: 0,
    errors: [] as string[],
    skipReasons: {} as Record<string, number>,
  };
  for (const p of pages) {
    if (p.ok) out.ok++;
    else if (POLICY_SKIP.test(p.error ?? '')) {
      out.skipped++;
      const reason = skipReason(p.error ?? '');
      out.skipReasons[reason] = (out.skipReasons[reason] ?? 0) + 1;
    } else {
      out.failed++;
      if (out.errors.length < 5) out.errors.push((p.error ?? 'unknown').slice(0, 200));
    }
  }
  return out;
}

/** Short reason for a policy skip, for counts in job results and /admin. */
export function skipReason(error: string): string {
  const m = POLICY_SKIP.exec(error);
  if (!m) return 'other';
  const r = m[1]!;
  if (r.startsWith('HTTP')) return error.slice(0, 8);
  if (r === 'Blocked URL') return /robots/i.test(error) ? 'robots' : 'blocked URL';
  return r;
}

export interface RecrawlPayload {
  slug: string;
}

/** App fields for the Explorer from its library row, with seed paths when it is a seed app. */
export async function exploreAppFor(sql: Sql, slug: string): Promise<ExploreApp | null> {
  const [a] = await sql<
    {
      slug: string;
      name: string;
      url: string;
      description: string | null;
      category: string | null;
      platforms: string[];
    }[]
  >`select slug, name, url, description, category, platforms from public.apps where slug = ${slug}`;
  if (!a) return null;
  const seed = SEED_APPS.find((s) => s.slug === slug);
  return {
    slug: a.slug,
    name: a.name,
    url: a.url,
    description: a.description ?? '',
    category: a.category ?? 'other',
    platforms: a.platforms,
    ...(seed ? { seedPaths: seed.paths, seedFlow: seed.flow } : {}),
  };
}

export function makeHandlers(sql: () => Sql = db) {
  const explore: Handler<ExploreJob | ExploreApp> = async (job) => {
    const p: ExploreJob = 'app' in job.payload ? job.payload : { app: job.payload };
    const r = await exploreApp(sql(), p.app, {
      ...(p.maxPages ? { maxPages: p.maxPages } : {}),
      ...(p.videoPages !== undefined ? { videoPages: p.videoPages } : {}),
    });
    if (p.candidateId)
      await sql()`update public.explorer_candidates set status = 'captured', app_id = ${r.appId}, updated_at = now()
        where id = ${p.candidateId}`;
    // Rebuild the app's pages, hubs and sitemaps now instead of at the next hourly revalidation.
    await notifyRevalidate({ apps: [p.app.slug] });
    return {
      costCents: r.costCents,
      result: {
        app: r.app,
        screens: r.screens,
        flows: r.flows,
        crops: r.crops,
        videos: r.videos,
        routes: r.routes,
        versionId: r.versionId,
        pages: pageOutcomes(r.pages),
      },
    };
  };
  const recrawl: Handler<RecrawlPayload> = async (job) => {
    const app = await exploreAppFor(sql(), job.payload.slug);
    if (!app) return { result: { skipped: 'app not found' } };
    const r = await recrawlApp(sql(), app);
    await notifyRevalidate({ apps: [app.slug] });
    return {
      costCents: r.explore.costCents,
      result: {
        screens: r.explore.screens,
        redesign: r.verdict?.redesign ?? false,
        postId: r.postId,
      },
    };
  };
  const schedule: Handler<Record<string, never>> = async () => {
    const due = await dueApps(
      sql(),
      new Date(),
      SEED_APPS.map((s) => s.slug),
    );
    const day = new Date().toISOString().slice(0, 10);
    for (const a of due)
      await queue().enqueue<RecrawlPayload>(
        'recrawl',
        { slug: a.slug },
        { appId: a.id, idempotencyKey: `recrawl:${a.slug}:${day}`, priority: a.isTop ? 10 : 0 },
      );
    return { result: { enqueued: due.map((a) => a.slug) } };
  };
  return { explore, recrawl, 'recrawl-schedule': schedule };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const handlers: Record<string, Handler<any>> = makeHandlers();
