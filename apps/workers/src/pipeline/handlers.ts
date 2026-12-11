import { db, type Sql } from '@1press/db';
import { queue, type Handler } from '../queue';
import { dueApps, recrawlApp } from '../recrawl/recrawl';
import { SEED_APPS } from '../seed/apps';
import { exploreApp, type ExploreApp } from './explore';

/**
 * Job handler registry: kind -> handler. Only kinds listed here are claimed by `pnpm worker`.
 * - explore: map, capture, analyze, score and publish one app (payload: the app).
 * - recrawl: the same for an app already in the library, plus Redesign watch (payload: { slug }).
 * - recrawl-schedule: enqueue a recrawl for every app past its cadence (run daily).
 */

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
  const explore: Handler<ExploreApp> = async (job) => {
    const r = await exploreApp(sql(), job.payload);
    return {
      costCents: r.costCents,
      result: { screens: r.screens, flows: r.flows, versionId: r.versionId },
    };
  };
  const recrawl: Handler<RecrawlPayload> = async (job) => {
    const app = await exploreAppFor(sql(), job.payload.slug);
    if (!app) return { result: { skipped: 'app not found' } };
    const r = await recrawlApp(sql(), app);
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
