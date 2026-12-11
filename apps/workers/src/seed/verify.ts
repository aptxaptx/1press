import { existsSync } from 'node:fs';
import path from 'node:path';
import { createDb, type Sql } from '@1press/db';
import { config } from '../config';

/** `pnpm seed:verify` (P1-17 acceptance): counts, credit and image files. */
export interface SeedCounts {
  apps: number;
  screens: number;
  flows: number;
  pricingApps: number;
  uncredited: number;
  missingFiles: string[];
}

export const SEED_TARGETS = { apps: 20, screens: 200, flows: 20, pricingApps: 10 };

export async function seedCounts(
  sql: Sql,
  storageDir = config.storageDir,
  mediaBase = config.mediaBase,
): Promise<SeedCounts> {
  const [c] = await sql<
    { apps: number; screens: number; flows: number; pricing: number; uncredited: number }[]
  >`
    select
      (select count(distinct app_id)::int from public.screens where status = 'published') as apps,
      (select count(*)::int from public.screens where status = 'published') as screens,
      (select count(*)::int from public.flows where status = 'published' and cardinality(screen_ids) >= 2) as flows,
      (select count(distinct app_id)::int from public.screens where screen_type = 'pricing' and status = 'published') as pricing,
      (select count(*)::int from public.screens s join public.apps a on a.id = s.app_id
         where coalesce(a.credit_name, '') = '' or coalesce(a.credit_url, '') = '') as uncredited`;
  const rows = await sql<
    { image_url: string; thumb_url: string | null }[]
  >`select image_url, thumb_url from public.screens`;
  const missingFiles: string[] = [];
  for (const r of rows) {
    for (const u of [r.image_url, r.thumb_url]) {
      if (!u || !u.startsWith(mediaBase + '/')) continue;
      const file = path.join(storageDir, u.slice(mediaBase.length + 1));
      if (!existsSync(file)) missingFiles.push(file);
    }
  }
  return {
    apps: c!.apps,
    screens: c!.screens,
    flows: c!.flows,
    pricingApps: c!.pricing,
    uncredited: c!.uncredited,
    missingFiles,
  };
}

export function seedProblems(c: SeedCounts): string[] {
  const p: string[] = [];
  if (c.apps < SEED_TARGETS.apps) p.push(`apps ${c.apps} < ${SEED_TARGETS.apps}`);
  if (c.screens < SEED_TARGETS.screens) p.push(`screens ${c.screens} < ${SEED_TARGETS.screens}`);
  if (c.flows < SEED_TARGETS.flows) p.push(`flows ${c.flows} < ${SEED_TARGETS.flows}`);
  if (c.pricingApps < SEED_TARGETS.pricingApps)
    p.push(`pricing pages ${c.pricingApps} < ${SEED_TARGETS.pricingApps}`);
  if (c.uncredited) p.push(`${c.uncredited} screens without credit`);
  if (c.missingFiles.length)
    p.push(`${c.missingFiles.length} image files missing, e.g. ${c.missingFiles[0]}`);
  return p;
}

if (process.argv[1]?.endsWith('verify.ts')) {
  const sql = createDb(config.databaseUrl, 1);
  seedCounts(sql)
    .then((c) => {
      const problems = seedProblems(c);
      console.log(JSON.stringify({ ...c, missingFiles: c.missingFiles.length }, null, 2));
      if (problems.length) {
        console.error(`seed:verify FAILED\n- ${problems.join('\n- ')}`);
        process.exitCode = 1;
      } else console.log('seed:verify OK');
    })
    .finally(() => sql.end());
}
