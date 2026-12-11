/** `pnpm --filter @1press/db seed`: migrate, then upsert canonical seed data (taxonomy). */
import { createDb, databaseUrl } from './index';
import { migrate } from './migrate';
import { seedTaxonomy } from './taxonomy';

const url = databaseUrl();
await migrate(url);
const sql = createDb(url, 2);
try {
  console.log(`taxonomy: ${await seedTaxonomy(sql)} terms`);
} finally {
  await sql.end();
}
