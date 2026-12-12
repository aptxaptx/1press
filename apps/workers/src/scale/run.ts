/**
 * `pnpm explorer:run` (P4-12): run the Explorer to the phase 4 targets.
 *   --discover        refresh explorer_candidates from the discover sources first
 *   --target N        apps to reach (default 100); the list is padded 15% for failures
 *   --concurrency N   explore jobs at once (default 4)
 *   --pages N         pages per app (default 14)
 *   --apps a,b        only these app slugs, re-run even if they ran today
 *   --skip-captured   leave out apps that already have current screens
 *   --dry-run         print the app list and stop
 * Jobs go through the queue (explorer_jobs), so failures, costs and replays show in /admin.
 */
import { parseArgs } from 'node:util';
import { createDb, type Sql } from '@1press/db';
import { closeBrowser } from '../capture/capture';
import { config } from '../config';
import { runDiscover } from '../discover';
import { safeFetch } from '../net/safe-fetch';
import { makeHandlers, type ExploreJob } from '../pipeline/handlers';
import { queue, runWorker } from '../queue';
import { SEED_APPS } from '../seed/apps';
import { WAVE2_APPS } from '../seed/wave2';
import { WAVE3_APPS } from '../seed/wave3';
import { explorerReport } from './report';

/** Free hosting subdomains: personal pages and demos, not products (D-engine-21). */
const SHARED_HOSTS =
  /\.(github\.io|gitlab\.io|vercel\.app|netlify\.app|pages\.dev|herokuapp\.com|substack\.com|notion\.site|framer\.website|webflow\.io|glitch\.me|replit\.app)$/;

export async function buildPlan(sql: Sql, target: number, pages: number): Promise<ExploreJob[]> {
  const jobs: ExploreJob[] = [...SEED_APPS, ...WAVE2_APPS, ...WAVE3_APPS].map((a) => ({
    app: { ...a, seedPaths: a.paths, seedFlow: a.flow },
    maxPages: pages,
    videoPages: 2,
  }));
  const want = Math.ceil(target * 1.15);
  if (jobs.length < want) {
    const taken = new Set(jobs.map((j) => new URL(j.app.url).hostname.replace(/^www\./, '')));
    const cands = await sql<{ id: string; url: string; name: string; category: string | null }[]>`
      select id, url, name, category from public.explorer_candidates
      where status = 'new' and platform = 'web' order by priority desc limit ${want * 3}`;
    for (const c of cands) {
      if (jobs.length >= want) break;
      const host = new URL(c.url).hostname.replace(/^www\./, '');
      if (taken.has(host) || SHARED_HOSTS.test(host)) continue;
      taken.add(host);
      const slug = host
        .replace(/\.[a-z]+$/, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40);
      if (!slug) continue;
      jobs.push({
        app: {
          slug,
          name: c.name,
          url: c.url,
          description: '',
          category: c.category ?? 'other',
          platforms: ['web'],
        },
        maxPages: pages,
        videoPages: 2,
        candidateId: c.id,
      });
    }
  }
  return jobs;
}

async function main() {
  // pnpm forwards a lone `--` when callers write `pnpm explorer:run -- --concurrency N`.
  const argv = process.argv.slice(2).filter((a) => a !== '--');
  const { values } = parseArgs({
    args: argv,
    options: {
      discover: { type: 'boolean', default: false },
      target: { type: 'string', default: '100' },
      concurrency: { type: 'string', default: '4' },
      pages: { type: 'string', default: '14' },
      apps: { type: 'string' },
      'skip-captured': { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
    },
  });
  const sql = createDb(config.databaseUrl, Number(values.concurrency) + 4);
  const started = Date.now();
  const log = (m: string, extra?: unknown) =>
    console.log(
      `[${((Date.now() - started) / 1000).toFixed(0)}s] ${m}${extra ? ' ' + JSON.stringify(extra) : ''}`,
    );
  try {
    if (values.discover) {
      const r = await runDiscover(sql, {
        fetchText: async (u) => (await safeFetch(u, { maxBytes: 8_000_000 })).text(),
      });
      log('discover', r);
    }
    let plan = await buildPlan(sql, Number(values.target), Number(values.pages));
    const only = values.apps ? new Set(values.apps.split(',').map((x) => x.trim())) : null;
    if (only) plan = plan.filter((j) => only.has(j.app.slug));
    if (values['skip-captured']) {
      const have = new Set(
        (
          await sql<{ slug: string }[]>`
            select distinct a.slug from public.apps a
            join public.screens s on s.app_id = a.id and s.superseded_at is null`
        ).map((r) => r.slug),
      );
      plan = plan.filter((j) => !have.has(j.app.slug));
    }
    log(
      `plan: ${plan.length} apps`,
      plan.map((j) => j.app.slug),
    );
    if (values['dry-run']) return;
    const q = queue();
    // Stable key across UTC midnight so a restart the next day does not double-queue.
    const batch = only ? new Date().toISOString() : `p4-12-${values.pages}p`;
    const alreadyDone = new Set(
      (
        await sql<{ slug: string }[]>`
          select distinct coalesce(payload->'app'->>'slug', payload->>'slug') as slug
          from public.explorer_jobs
          where kind = 'explore' and status = 'done'`
      ).map((r) => r.slug),
    );
    for (const j of plan) {
      if (!only && alreadyDone.has(j.app.slug)) continue;
      await q.enqueue('explore', j, {
        idempotencyKey: `scale:${j.app.slug}:${batch}`,
        maxAttempts: 2,
      });
    }
    const controller = new AbortController();
    const watch = setInterval(async () => {
      const s = (await q.stats()).byKind.explore;
      if (s) log(`queue: ${s.queued} queued, ${s.running} running, ${s.done} done, ${s.dead} dead`);
      if (s && s.queued + s.running === 0) controller.abort();
    }, 30_000);
    const handlers = makeHandlers(() => sql);
    const stuckAfterMs = 8 * 60_000;
    await runWorker({
      queue: q,
      handlers: { explore: handlers.explore },
      concurrency: Number(values.concurrency),
      pollMs: 2000,
      signal: controller.signal,
      stuckAfterMs,
      stuckCheckEveryMs: 30_000,
      log: (m, extra) => {
        log(m, extra);
        if (m === 'recovered stuck jobs') {
          log('exiting after stuck recovery so slots can clear');
          controller.abort();
        }
      },
    });
    clearInterval(watch);
    const report = await explorerReport(sql);
    log('report', report);
  } finally {
    await closeBrowser();
    await sql.end();
  }
}

if (process.argv[1]?.endsWith('run.ts'))
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
