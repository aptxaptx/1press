import { mkdirSync, writeFileSync } from 'node:fs';
import { createDb } from '@1press/db';
import { closeBrowser } from '../capture/capture';
import { config } from '../config';
import { exploreApp, type ExploreReport } from '../pipeline/explore';
import { SEED_APPS, SEED_PAGES_PER_APP } from './apps';

/**
 * P1-17: run the Explorer over the launch seed list (Discover-lite). Usage:
 *   pnpm --filter @1press/workers seed [slug ...]   (DATABASE_URL picks the database)
 */
const LOG_DIR = new URL('../../../../logs/', import.meta.url).pathname;

async function main() {
  const only = process.argv.slice(2).filter((a) => !a.startsWith('-'));
  const concurrency = Number(process.env.SEED_CONCURRENCY ?? 3);
  await ensureDatabase(config.databaseUrl);
  // Computed specifier: keeps tsc out of migrate.ts until main fixes it (docs/lanes/requests.md).
  const migrateModule = '@1press/db/migrate';
  const { migrate } = (await import(migrateModule)) as {
    migrate: (url: string) => Promise<string[]>;
  };
  await migrate(config.databaseUrl);
  const sql = createDb(config.databaseUrl, concurrency + 2);
  mkdirSync(LOG_DIR, { recursive: true });
  const apps = SEED_APPS.filter((a) => !only.length || only.includes(a.slug));
  const reports: ExploreReport[] = [];
  const queue = [...apps];
  const started = Date.now();
  const log = (m: string) => console.log(`[${((Date.now() - started) / 1000).toFixed(0)}s] ${m}`);

  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      for (let app = queue.shift(); app; app = queue.shift()) {
        log(`start ${app.slug}`);
        try {
          const r = await exploreApp(
            sql,
            { ...app, seedPaths: app.paths, seedFlow: app.flow },
            { maxPages: SEED_PAGES_PER_APP, log },
          );
          reports.push(r);
          log(
            `done ${app.slug}: ${r.pages.filter((p) => p.ok).length} pages, ${r.screens} screens, ${r.flows} flows`,
          );
        } catch (e) {
          log(`FAILED ${app.slug}: ${e instanceof Error ? e.stack : String(e)}`);
        }
        writeFileSync(`${LOG_DIR}seed-report.json`, JSON.stringify(reports, null, 2));
      }
    }),
  );
  await closeBrowser();
  await sql.end();
  const ok = reports.filter((r) => r.screens > 0).length;
  log(
    `seed finished: ${ok}/${apps.length} apps, ${reports.reduce((a, r) => a + r.screens, 0)} screens, ${reports.reduce((a, r) => a + r.flows, 0)} flows`,
  );
}

async function ensureDatabase(url: string) {
  const name = new URL(url).pathname.slice(1);
  const admin = createDb(url.replace(/\/[^/]+$/, '/postgres'), 1);
  const [row] = await admin`select 1 as x from pg_database where datname = ${name}`;
  if (!row) await admin.unsafe(`create database "${name.replace(/"/g, '')}"`);
  await admin.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
