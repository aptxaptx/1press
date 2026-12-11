# @1press/workers

Explorer and Press workers: one job queue, Playwright capture, analysis, scoring and publishing.

## Run locally

```bash
pnpm --filter @1press/workers worker          # claim and run jobs (explore, recrawl, recrawl-schedule, press...)
pnpm --filter @1press/workers seed [slug ...] # Explorer over the launch seed list (P1-17)
pnpm --filter @1press/workers seed:verify     # counts, credit and image files
pnpm --filter @1press/workers seed:patterns   # load the curated patterns (P1-18)
pnpm --filter @1press/workers queue:replay --kind explore [--dry-run]   # requeue dead jobs
```

Without keys everything runs on local fallbacks: Postgres queue instead of Redis, local storage
instead of R2, heuristic tagging and rubric instead of Claude. `ffmpeg` on PATH (or `FFMPEG_PATH`)
enables interaction videos; without it they are skipped with a logged reason.

## Deploy to Fly.io

Two process groups from one image (`fly.toml`):

- `worker`: Playwright workers (2 jobs each, 4 GB). Stopped when idle.
- `scaler`: one small always-on machine that starts and stops `worker` machines from the queue
  depth every 30 s (`src/ops/scale.ts`): machines = ceil((ready + running jobs) / 2), between
  `SCALE_MIN` and `SCALE_MAX`. Stopping sends SIGINT; the worker finishes in-flight jobs
  (`kill_timeout` 300 s) and anything longer is requeued by the queue's stuck-job recovery.

```bash
flyctl apps create onepress-workers
flyctl volumes create worker_data --region iad --size 5   # one per worker machine
flyctl secrets set --app onepress-workers DATABASE_URL=... ANTHROPIC_API_KEY=... \
  UPSTASH_REDIS_REST_URL=... UPSTASH_REDIS_REST_TOKEN=... \
  R2_ACCOUNT_ID=... R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... R2_BUCKET=... R2_PUBLIC_BASE=... \
  FLY_API_TOKEN="$(flyctl tokens create deploy --app onepress-workers)"
flyctl deploy --config apps/workers/fly.toml --dockerfile apps/workers/Dockerfile .
flyctl scale count worker=8 scaler=1 --app onepress-workers   # the pool the scaler draws from
```

Schedule the daily recrawl sweep by enqueuing a `recrawl-schedule` job once a day (a Fly
scheduled machine or any cron): `pnpm exec tsx -e "import('./src/queue').then(m => m.queue().enqueue('recrawl-schedule', {}, { idempotencyKey: 'recrawl-schedule:' + new Date().toISOString().slice(0, 10) }))"`.

Failures: dead jobs show in /admin; fix the cause, then `pnpm queue:replay --kind <kind>`.
