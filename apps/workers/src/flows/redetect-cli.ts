/** `pnpm flows:redetect [--app slug]`: rebuild flows for every app (or one) from current captures. */
import { parseArgs } from 'node:util';
import { createDb } from '@1press/db';
import { config } from '../config';
import { storage } from '../storage';
import { redetectApp } from './redetect';

async function main() {
  const { values } = parseArgs({ options: { app: { type: 'string' } } });
  const sql = createDb(config.databaseUrl, 4);
  const store = storage();
  try {
    const apps = await sql<{ id: string; slug: string }[]>`
      select id, slug from public.apps
      where ${values.app ?? null}::text is null or slug = ${values.app ?? null}
      order by slug`;
    const totals = { apps: 0, flows: 0, removed: 0, fetched: 0 };
    // A few apps at once; each app still fetches its own pages one by one with a host gap.
    const queue = [...apps];
    await Promise.all(
      Array.from({ length: 6 }, async () => {
        for (let a = queue.shift(); a; a = queue.shift()) {
          const r = await redetectApp(sql, a, { storage: store, log: console.log });
          totals.apps++;
          totals.flows += r.flows;
          totals.removed += r.removed;
          totals.fetched += r.fetched;
          console.log(`${a.slug}: ${r.flows} flows (${r.removed} removed, ${r.fetched} fetched)`);
        }
      }),
    );
    console.log('totals', JSON.stringify(totals));
  } finally {
    await sql.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
