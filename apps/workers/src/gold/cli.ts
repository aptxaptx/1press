/**
 * `pnpm gold:eval [--check]`: run the tagging eval against the gold set (P4-11). With --check
 * (the self-check loop) it passes when no labels exist yet and fails on a regression.
 */
import { createDb } from '@1press/db';
import { config } from '../config';
import { storage } from '../storage';
import { runEval } from './eval';

async function main() {
  const check = process.argv.includes('--check');
  const sql = createDb(config.databaseUrl, 2);
  try {
    const r = await runEval(sql, storage());
    if (!r) {
      console.log('gold:eval: no gold labels yet (label screens at /admin/gold)');
      return;
    }
    console.log(JSON.stringify(r, null, 2));
    if (check && r.regressions.length) {
      console.error(`gold:eval regression: ${r.regressions.join('; ')}`);
      process.exitCode = 1;
    }
  } finally {
    await sql.end();
  }
}
void main();
