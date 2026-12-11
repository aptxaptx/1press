/**
 * Scaler process (`pnpm scale`, the fly.toml "scaler" process): every SCALE_INTERVAL_MS sizes the
 * worker machines to the queue. FLY_APP_NAME and FLY_API_TOKEN come from Fly; without the token
 * it logs the plan only.
 */
import { queue } from '../queue';
import { DEFAULT_POLICY, flyMachines, scaleOnce } from './scale';

const token = process.env.FLY_API_TOKEN;
const app = process.env.FLY_APP_NAME ?? 'onepress-workers';
const api = token ? flyMachines(app, token) : null;
const policy = {
  min: Number(process.env.SCALE_MIN ?? DEFAULT_POLICY.min),
  max: Number(process.env.SCALE_MAX ?? DEFAULT_POLICY.max),
  jobsPerMachine: Number(process.env.WORKER_CONCURRENCY ?? DEFAULT_POLICY.jobsPerMachine),
};
const interval = Number(process.env.SCALE_INTERVAL_MS ?? 30_000);
let stopping = false;
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => (stopping = true));

async function loop() {
  if (!api) console.log('[scaler] FLY_API_TOKEN missing: dry run');
  while (!stopping) {
    try {
      const plan = await scaleOnce(queue(), api, policy);
      if (plan.start.length || plan.stop.length || plan.missing || plan.dry)
        console.log('[scaler]', JSON.stringify(plan));
    } catch (e) {
      console.error('[scaler] pass failed', e instanceof Error ? e.message : e);
    }
    await new Promise((r) => setTimeout(r, interval));
  }
  process.exit(0);
}
void loop();
