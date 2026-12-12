/**
 * Drain existing explore jobs without re-enqueueing the scale plan.
 * Usage: pnpm exec tsx src/scale/drain.ts --concurrency 5
 */
import { parseArgs } from 'node:util';
import { createDb } from '@1press/db';
import { closeBrowser } from '../capture/capture';
import { config } from '../config';
import { makeHandlers } from '../pipeline/handlers';
import { queue, runWorker } from '../queue';

async function main() {
  const argv = process.argv.slice(2).filter((a) => a !== '--');
  const { values } = parseArgs({
    args: argv,
    options: { concurrency: { type: 'string', default: '5' } },
  });
  const concurrency = Number(values.concurrency);
  const sql = createDb(config.databaseUrl, concurrency + 4);
  const started = Date.now();
  const log = (m: string, extra?: unknown) =>
    console.log(
      `[${((Date.now() - started) / 1000).toFixed(0)}s] ${m}${extra ? ' ' + JSON.stringify(extra) : ''}`,
    );
  try {
    const q = queue();
    const controller = new AbortController();
    const watch = setInterval(async () => {
      const s = (await q.stats()).byKind.explore;
      if (s) log(`queue: ${s.queued} queued, ${s.running} running, ${s.done} done, ${s.dead} dead`);
      if (s && s.queued + s.running === 0) controller.abort();
    }, 30_000);
    // Immediate first status line
    {
      const s = (await q.stats()).byKind.explore;
      if (s) log(`queue: ${s.queued} queued, ${s.running} running, ${s.done} done, ${s.dead} dead`);
      if (s && s.queued + s.running === 0) {
        clearInterval(watch);
        log('nothing to drain');
        return;
      }
    }
    const handlers = makeHandlers(() => sql);
    // Short stuck window: hung Playwright sessions must not pin slots for 15+ minutes.
    const stuckAfterMs = 8 * 60_000;
    await runWorker({
      queue: q,
      handlers: { explore: handlers.explore },
      concurrency,
      pollMs: 2000,
      signal: controller.signal,
      stuckAfterMs,
      stuckCheckEveryMs: 30_000,
      log: (m, extra) => {
        log(m, extra);
        // After recovering stuck rows the old handler promises still occupy slots —
        // exit so a supervisor (tmux) can restart a clean worker.
        if (m === 'recovered stuck jobs') {
          log('exiting after stuck recovery so slots can clear');
          controller.abort();
        }
      },
    });
    clearInterval(watch);
    log('drain complete');
  } finally {
    await Promise.race([closeBrowser(), new Promise((r) => setTimeout(r, 10_000))]);
    await Promise.race([sql.end({ timeout: 5 }), new Promise((r) => setTimeout(r, 5_000))]);
    // Playwright can leave handles open; exit so the tmux loop can restart.
    process.exit(0);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
