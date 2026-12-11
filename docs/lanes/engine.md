# Lane: engine

Worktree ~/1press-lanes/engine, branch lane/engine, dev port 3001. Owns P1-14 to P1-18 and phase 4 (Explorer). Task details in docs/PLAN.md.

## Checklist

### Phase 1
- [x] P1-14 Safe fetch and capture worker
- [x] P1-15 Job queue
- [x] P1-16 Analyze and tag
- [x] P1-17 First 20 apps
- [x] P1-18 First patterns

### Phase 4
- [x] P4-01 Discover sources
- [x] P4-02 Site mapper
- [x] P4-03 Interaction videos
- [x] P4-04 Flow detection
- [x] P4-05 Element crops
- [x] P4-06 Score stage
- [x] P4-07 Recrawl and redesign watch
- [x] P4-08 Mobile capture
- [x] P4-09 Worker scaling
- [x] P4-10 Admin dashboard
- [x] P4-11 Gold set tooling
- [ ] P4-12 Scale run
- [ ] P4-13 Phase 4 gate

## Environment notes

- `.bin` is a symlink to ~/1press/.bin (pnpm, pgext). PATH: `export PATH=$PWD/.bin/pnpm/bin:$PATH`.
- Postgres 18 is main's cluster on 127.0.0.1:54322. The macOS sandbox blocks localhost TCP, so DB commands and DB tests run outside the sandbox.
- Lane dev data lives in database `onepress_engine` (D-engine-01), never in main's `onepress`.
- All keys in .env are empty: Claude, Redis, R2 run on mocks (D-01, D-05, D-06, D-08).

## Decisions (lane)

See docs/DECISIONS.md entries D-engine-*.

## Capture issues found while curating (fixed in D-engine-20, verify during P4-12)

- Cookie banners still cover content on Mercury, Perplexity, Claude, GitHub, Stripe (CSS hiding misses them). Add selectors or a consent-dialog heuristic that hides fixed bottom overlays with accept/reject buttons.
- Lazy sections render as empty black on Vercel home and Perplexity Pro: scroll the page in steps before the full-page shot and wait for images.
- Revolut /our-pricing-plans is labeled dark by appearance but is mostly light (D-engine-12 uses the first screen background); use the area-weighted background of the full page.

## Next steps

1. P4-10 /admin and P4-11 /admin/gold web pages: built by a subagent in apps/web/app/admin, apps/web/lib/admin, e2e/engine (uncommitted until reviewed). Review, run e2e on port 3001, commit, tick P4-10 and P4-11.
2. P4-12 scale run in progress: `pnpm --filter @1press/workers explorer:run --concurrency 4 --pages 14` into onepress_engine, log in logs/scale.log. When done: `DATABASE_URL=postgres://postgres@127.0.0.1:54322/onepress_engine pnpm --filter @1press/workers explorer:report`; replay dead jobs or add apps if short; tick P4-12.
3. P4-13: e2e/gates/phase4.spec.ts (explorer report, /admin coverage, crops, videos, gold eval check), senior review (5 weakest, fix top 3), tag phase-4 on lane branch, write docs/lanes/engine.DONE.
