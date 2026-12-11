import { createDb } from '@1press/db';
import { config } from '../config';
import { explorerReport } from './report';

async function main() {
  const sql = createDb(config.databaseUrl, 2);
  try {
    const r = await explorerReport(sql);
    console.log(JSON.stringify(r, null, 2));
    if (r.problems.length) {
      console.error(`explorer:report: ${r.problems.join('; ')}`);
      process.exitCode = 1;
    } else console.log('explorer:report OK');
  } finally {
    await sql.end();
  }
}
void main();
