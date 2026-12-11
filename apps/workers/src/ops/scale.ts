import type { Queue, QueueStats } from '../queue';

/**
 * Worker scaling (P4-09). Fly scales HTTP services by request load; queue workers have no
 * requests, so a small always-on scaler process sizes the Playwright worker machines from the
 * queue depth through the Fly Machines API (D-engine-19). Without FLY_API_TOKEN it runs dry.
 */

export interface ScalePolicy {
  min: number;
  max: number;
  /** Jobs one machine handles at once (its WORKER_CONCURRENCY). */
  jobsPerMachine: number;
}

export const DEFAULT_POLICY: ScalePolicy = { min: 0, max: 8, jobsPerMachine: 2 };

/** Machines needed for the work in the queue: ready plus running jobs, rounded up. */
export function desiredMachines(
  stats: Pick<QueueStats, 'byStatus'>,
  p: ScalePolicy = DEFAULT_POLICY,
): number {
  const work = (stats.byStatus.queued ?? 0) + (stats.byStatus.running ?? 0);
  return Math.min(p.max, Math.max(p.min, Math.ceil(work / Math.max(1, p.jobsPerMachine))));
}

export interface Machine {
  id: string;
  state: string;
  /** Fly process group from fly.toml [processes]. */
  group: string;
}

export interface MachinesApi {
  list(): Promise<Machine[]>;
  start(id: string): Promise<void>;
  stop(id: string): Promise<void>;
}

export interface ScalePlan {
  desired: number;
  running: number;
  start: string[];
  stop: string[];
  /** Machines needed beyond those that exist: add them with `fly scale count`. */
  missing: number;
}

const UP = new Set(['started', 'starting']);

/** What to start or stop so `desired` worker machines run. Stopping drains: the worker finishes in-flight jobs on SIGINT. */
export function planScale(machines: Machine[], desired: number, group = 'worker'): ScalePlan {
  const mine = machines.filter(
    (m) => m.group === group && m.state !== 'destroyed' && m.state !== 'destroying',
  );
  const up = mine.filter((m) => UP.has(m.state));
  const down = mine.filter((m) => !UP.has(m.state));
  const plan: ScalePlan = { desired, running: up.length, start: [], stop: [], missing: 0 };
  if (up.length < desired) {
    plan.start = down.slice(0, desired - up.length).map((m) => m.id);
    plan.missing = Math.max(0, desired - up.length - plan.start.length);
  } else if (up.length > desired) {
    plan.stop = up.slice(desired).map((m) => m.id);
  }
  return plan;
}

/** Fly Machines REST API (https://api.machines.dev). */
export function flyMachines(
  app: string,
  token: string,
  fetcher: typeof fetch = fetch,
): MachinesApi {
  const base = `https://api.machines.dev/v1/apps/${encodeURIComponent(app)}/machines`;
  const call = async (path: string, method = 'GET') => {
    const res = await fetcher(`${base}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error(`fly ${method} ${path || '/'}: HTTP ${res.status}`);
    const text = await res.text();
    return text ? (JSON.parse(text) as unknown) : null;
  };
  return {
    async list() {
      const rows = (await call('')) as {
        id: string;
        state: string;
        config?: { metadata?: Record<string, string> };
      }[];
      return rows.map((m) => ({
        id: m.id,
        state: m.state,
        group: m.config?.metadata?.fly_process_group ?? 'app',
      }));
    },
    async start(id) {
      await call(`/${id}/start`, 'POST');
    },
    async stop(id) {
      await call(`/${id}/stop`, 'POST');
    },
  };
}

/** One scaling pass: read the queue, plan, apply (unless dry). */
export async function scaleOnce(
  queue: Queue,
  api: MachinesApi | null,
  policy: ScalePolicy = DEFAULT_POLICY,
): Promise<ScalePlan & { dry: boolean }> {
  const desired = desiredMachines(await queue.stats(), policy);
  if (!api) return { desired, running: 0, start: [], stop: [], missing: 0, dry: true };
  const plan = planScale(await api.list(), desired);
  for (const id of plan.start) await api.start(id);
  for (const id of plan.stop) await api.stop(id);
  return { ...plan, dry: false };
}
