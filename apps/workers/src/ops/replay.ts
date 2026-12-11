/**
 * Dead-letter replay (`pnpm queue:replay [--kind K] [--app APP_ID] [--id JOB_ID ...] [--dry-run]`).
 * Requeues dead jobs with attempts reset. Fix the cause first; the job error is in /admin.
 */
import { parseArgs } from 'node:util';
import { queue } from '../queue';
import type { DeadFilter, Queue } from '../queue/types';

export function replayFilter(argv: string[]): { filter: DeadFilter; dryRun: boolean } {
  const { values } = parseArgs({
    args: argv,
    options: {
      kind: { type: 'string' },
      app: { type: 'string' },
      id: { type: 'string', multiple: true },
      'dry-run': { type: 'boolean', default: false },
    },
    strict: true,
  });
  const filter: DeadFilter = {};
  if (values.kind) filter.kind = values.kind;
  if (values.app) filter.appId = values.app;
  if (values.id?.length) filter.ids = values.id;
  return { filter, dryRun: !!values['dry-run'] };
}

export async function replay(
  q: Queue,
  argv: string[],
): Promise<{ dead: number; replayed: number }> {
  const { filter, dryRun } = replayFilter(argv);
  const stats = await q.stats();
  const dead = filter.kind ? (stats.byKind[filter.kind]?.dead ?? 0) : stats.byStatus.dead;
  if (dryRun) return { dead, replayed: 0 };
  return { dead, replayed: await q.replayDead(filter) };
}

if (process.argv[1]?.endsWith('replay.ts')) {
  replay(queue(), process.argv.slice(2))
    .then((r) => {
      console.log(JSON.stringify(r));
      process.exit(0);
    })
    .catch((e) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    });
}
