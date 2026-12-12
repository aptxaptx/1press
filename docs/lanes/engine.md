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

## Next steps

1. P4-12: wave 3 crawl running (`explorer:run --skip-captured --concurrency 5 --pages 14`, log logs/scale3b.log). When it finishes: re-run thin apps with the new planner (D-engine-25), e.g. `pnpm explorer:run --apps anthropic,allbirds,calm,medium,mastodon,bluesky,runway,airbnb,webflow --pages 14` (also any app with ok <= 2 pages in its latest job), then `pnpm flows:redetect`, then `pnpm explorer:report`. All with DATABASE_URL=postgres://postgres@127.0.0.1:54322/onepress_engine, outside the sandbox. Tick P4-12 when the report has no problems.
2. P4-13: run `cd e2e && pnpm exec playwright test -c engine/playwright.config.ts` (admin e2e + gates/phase4) with web on 3001 against onepress_engine. Senior review: weaknesses found so far are logged under "Phase 4 review" below. Main tags phase-4 after merge (as press lane, D-press-09). Then write docs/lanes/engine.DONE and stop.

## Phase 4 review (senior designer and engineer)

Weakest five, top three fixed:
1. Fixed: flows used two flow types outside the taxonomy and too few templates (134 flows); now taxonomy-only, more templates, root as home, fallbacks, flows:redetect (D-engine-23).
2. Fixed: guessed seed paths took page-type slots before real nav links, so several big sites were captured as one page (D-engine-25).
3. Fixed: policy skips were invisible (whole apps skipped with no reason) and robots.txt fetches failed on large response headers (Webflow) (D-engine-24).
4. Logged: about 5 of 103 root pages are tagged as another screen type (pricing, sign-up, other); the tagger could use the root URL as a strong home signal. Flows already treat the root as home. (docs/IMPROVEMENTS.md)
5. Logged: Instagram and Threads (seed list) are not captured; robots.txt and Meta's notice forbid it. They need a claim or a manual submission. (docs/IMPROVEMENTS.md)

## Capture issues found while curating (fixed in D-engine-20, verify during P4-12)

- Cookie banners still cover content on Mercury, Perplexity, Claude, GitHub, Stripe (CSS hiding misses them). Add selectors or a consent-dialog heuristic that hides fixed bottom overlays with accept/reject buttons.
- Lazy sections render as empty black on Vercel home and Perplexity Pro: scroll the page in steps before the full-page shot and wait for images.
- Revolut /our-pricing-plans is labeled dark by appearance but is mostly light (D-engine-12 uses the first screen background); use the area-weighted background of the full page.

## Progress (2026-12-11 cloud)

P4-12 draining (`tmux 1press-scale` via `apps/workers/src/scale/drain.ts`, log `logs/scale-p4.log`). Snapshot 2026-12-12 00:53 UTC: ~81 apps / ~2950 screens / ~232 flows earlier; mid-report problems were count targets only (failureRate 0.017, 0 dead). Fixed worker stuck-recovery so hung captures cannot block the loop; added drain-only runner after a UTC-midnight requeue. Continue until queue empty → thin re-run (`scripts/p4-thin-rerun.sh`) → `flows:redetect` → clean `explorer:report` → tick P4-12.
