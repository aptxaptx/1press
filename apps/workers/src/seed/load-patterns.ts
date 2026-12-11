import { createDb } from '@1press/db';
import { config } from '../config';
import { loadPatterns, readCurated } from './patterns';

/** `pnpm seed:patterns` (P1-18): load the curated patterns into DATABASE_URL. */
async function main() {
  const sql = createDb(config.databaseUrl, 2);
  try {
    const res = await loadPatterns(sql, readCurated());
    console.log(JSON.stringify(res, null, 2));
    if (res.missingScreens.length) process.exitCode = 1;
  } finally {
    await sql.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
