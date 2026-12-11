/**
 * Press job loop: claims queued presses and Taste DNA rows from Postgres with
 * FOR UPDATE SKIP LOCKED (DECISIONS D-06), runs up to two at a time, retries once, and shuts
 * down gracefully. Run: `tsx apps/workers/src/press/worker.ts` (add `--once` to drain and exit).
 */
import { db, type Sql } from '@1press/db';
import { closeBrowser } from './capture';
import { runDna, type DnaOptions } from './dna';
import { runPress, type PressRow, type RunOptions } from './pipeline';

export const POLL_MS = 300;
export const CONCURRENCY = 2;

export async function claimPress(sql: Sql): Promise<PressRow | null> {
  const [row] = await sql<PressRow[]>`
    update public.presses set status = 'capturing', started_at = now(), attempts = attempts + 1
    where id = (
      select id from public.presses where status = 'queued'
      order by created_at for update skip locked limit 1
    )
    returning id, input_url, upload_url, input_kind, taste_id, status, attempts, started_at`;
  return row ?? null;
}

export async function claimDna(sql: Sql): Promise<{ domain: string; attempts: number } | null> {
  const [row] = await sql<{ domain: string; attempts: number }[]>`
    update public.taste_dna set status = 'capturing', attempts = attempts + 1
    where domain = (
      select domain from public.taste_dna where status = 'queued'
      order by created_at for update skip locked limit 1
    )
    returning domain, attempts`;
  return row ?? null;
}

export interface WorkerOptions {
  /** Drain the queue and resolve instead of polling forever. */
  once?: boolean;
  sql?: Sql;
  concurrency?: number;
  press?: Omit<RunOptions, 'sql'>;
  dna?: Omit<DnaOptions, 'sql'>;
  signal?: AbortSignal;
}

export interface PressWorker {
  /** Resolves when the loop has stopped and in-flight jobs have finished. */
  done: Promise<void>;
  stop: () => Promise<void>;
}

export function startPressWorker(opts: WorkerOptions = {}): PressWorker {
  const sql = opts.sql ?? db();
  const limit = opts.concurrency ?? CONCURRENCY;
  const active = new Set<Promise<unknown>>();
  let stopping = false;
  let wake: (() => void) | null = null;
  const sleep = (ms: number) =>
    new Promise<void>((resolve) => {
      const t = setTimeout(resolve, ms);
      wake = () => {
        clearTimeout(t);
        resolve();
      };
    });

  const track = (p: Promise<unknown>) => {
    active.add(p);
    p.finally(() => {
      active.delete(p);
      wake?.();
    });
  };

  const loop = async () => {
    while (!stopping && !opts.signal?.aborted) {
      let claimed = false;
      while (active.size < limit) {
        const press = await claimPress(sql).catch((err) => {
          console.error('[press] claim failed', err);
          return null;
        });
        if (press) {
          track(runPress(press, { ...opts.press, sql }));
          claimed = true;
          continue;
        }
        const dna = await claimDna(sql).catch(() => null);
        if (dna) {
          track(runDna(dna, { ...opts.dna, sql }));
          claimed = true;
          continue;
        }
        break;
      }
      if (opts.once && !claimed && active.size === 0) break;
      await sleep(claimed && active.size < limit ? 0 : POLL_MS);
    }
    await Promise.allSettled([...active]);
  };

  const done = loop();
  return {
    done,
    stop: async () => {
      stopping = true;
      wake?.();
      await done;
    },
  };
}

const isMain = (() => {
  try {
    return process.argv[1] !== undefined && new URL(import.meta.url).pathname === process.argv[1];
  } catch {
    return false;
  }
})();

if (isMain || process.argv[1]?.endsWith('press/worker.ts')) {
  const once = process.argv.includes('--once');
  const worker = startPressWorker({ once });
  console.log(`[press] worker started (concurrency ${CONCURRENCY}${once ? ', once' : ''})`);
  const shutdown = async (sig: string) => {
    console.log(`[press] ${sig}: finishing in-flight jobs`);
    await worker.stop();
  };
  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
  worker.done
    .then(async () => {
      await closeBrowser();
      await db().end({ timeout: 5 });
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('[press] worker crashed', err);
      await closeBrowser();
      process.exit(1);
    });
}
