/**
 * Worker process entry (`pnpm --filter @1press/workers dev|worker`). Polls the job queue and runs
 * the registered pipeline handlers; SIGINT/SIGTERM stop it gracefully after in-flight jobs finish.
 */
import { handlers } from './pipeline/handlers';
import { queue, runWorker } from './queue';

const controller = new AbortController();
for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    if (controller.signal.aborted) process.exit(1);
    console.log(`[worker] ${sig}: finishing in-flight jobs`);
    controller.abort();
  });
}

const q = queue();
const concurrency = Number(process.env.WORKER_CONCURRENCY || 2);
console.log(
  `[worker] driver=${q.driver} concurrency=${concurrency} kinds=${Object.keys(handlers).join(',') || '(none)'}`,
);

runWorker({
  queue: q,
  handlers,
  concurrency,
  pollMs: Number(process.env.WORKER_POLL_MS || 1000),
  signal: controller.signal,
  log: (msg, extra) => console.log(`[worker] ${msg}`, extra ? JSON.stringify(extra) : ''),
})
  .then((s) => {
    console.log(`[worker] stopped: ${s.completed} done, ${s.failed} failed`);
    process.exit(0);
  })
  .catch((e) => {
    console.error('[worker] crashed', e);
    process.exit(1);
  });
