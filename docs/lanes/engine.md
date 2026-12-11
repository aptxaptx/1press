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
- [ ] P4-09 Worker scaling
- [ ] P4-10 Admin dashboard
- [ ] P4-11 Gold set tooling
- [ ] P4-12 Scale run
- [ ] P4-13 Phase 4 gate

## Environment notes

- `.bin` is a symlink to ~/1press/.bin (pnpm, pgext). PATH: `export PATH=$PWD/.bin/pnpm/bin:$PATH`.
- Postgres 18 is main's cluster on 127.0.0.1:54322. The macOS sandbox blocks localhost TCP, so DB commands and DB tests run outside the sandbox.
- Lane dev data lives in database `onepress_engine` (D-engine-01), never in main's `onepress`.
- All keys in .env are empty: Claude, Redis, R2 run on mocks (D-01, D-05, D-06, D-08).

## Decisions (lane)

See docs/DECISIONS.md entries D-engine-*.

## Capture issues found while curating (fix before P4-12)

- Cookie banners still cover content on Mercury, Perplexity, Claude, GitHub, Stripe (CSS hiding misses them). Add selectors or a consent-dialog heuristic that hides fixed bottom overlays with accept/reject buttons.
- Lazy sections render as empty black on Vercel home and Perplexity Pro: scroll the page in steps before the full-page shot and wait for images.
- Revolut /our-pricing-plans is labeled dark by appearance but is mostly light (D-engine-12 uses the first screen background); use the area-weighted background of the full page.

## Next steps

1. P4-09 worker scaling: Dockerfile + fly.toml for apps/workers, a queue-depth autoscaler (Fly Machines API, mocked without FLY_API_TOKEN), dead-letter replay CLI.
2. P4-10 /admin dashboard (apps/web/app/admin, lane-owned route): queue, failures, coverage, tagging accuracy, cost and AI spend, budgets, takedowns, users and roles.
3. P4-11 gold set labeling UI and accuracy eval.
4. P4-12 scale run to 100 apps (fix the capture issues above first), then P4-13 gate.
