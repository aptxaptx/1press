# Lane: press

Owns phase 2 (except P2-10) and phase 3. Worktree ~/1press-lanes/press, branch lane/press, dev port 3003.
Task details: docs/PLAN.md. Tick tasks here, never in docs/PROGRESS.md.

## Phase 2. Press my app

- [x] P2-01 Press data and limits
- [x] P2-02 Tastes
- [x] P2-03 Press pipeline: capture and score
- [x] P2-04 Reprint generation
- [x] P2-05 Screenshot input
- [x] P2-06 Press page and roller animation
- [x] P2-07 Result page
- [x] P2-08 Share cards
- [x] P2-09 Taste DNA
- [x] P2-11 Phase 2 gate

## Phase 3. Benchmark

- [x] P3-01 Benchmark schema
- [x] P3-02 Twenty briefs
- [x] P3-03 Runner
- [x] P3-04 Blind voting
- [x] P3-05 Leaderboard
- [x] P3-06 Monthly schedule and report
- [x] P3-07 Phase 3 gate (mechanics green on a labeled fixture pilot; real numbers wait on model keys, see D-press-11)

## Where things live

- `packages/taste/src/press/`: pure, client-safe contracts: taste token sets, surprise me, prompt builder (`index.ts`); server-only limits, hashing and budget (`limits.ts`).
- `packages/db/migrations/*_press_*.sql`: press lane migrations. RLS tests in `packages/db/test/press.test.ts`.
- `apps/workers/src/press/`: press and Taste DNA pipeline (safe fetch, capture, score, outline, reprint, render) and its job loop.
- `apps/web/app/press`, `app/r/[id]`, `app/dna/[domain]`, `app/benchmark`: routes. Server helpers in `apps/web/lib/press/`.

## Local environment notes

- Lane Postgres: `PGPORT_LOCAL=54333 bash scripts/pg.sh start` (main uses 54322). Tests: `DATABASE_URL=postgres://postgres@127.0.0.1:54333/onepress`.
- `.bin` is a symlink to ~/1press/.bin (pnpm, pgvector).
- The sandbox blocks local TCP; DB tests and dev servers run outside it.

## Decisions (lane-local; mirrored to docs/DECISIONS.md as D-press-NN)

- D-press-01 Tastes are our own readings of each product's public look, free or system fonts only, every one labeled "-inspired" with a "not affiliated" credit line. Accent colors are adjusted until white text passes 4.5:1, so they are close to, not exact copies of, the originals.
- D-press-02 "Surprise me" uses a 6-dimension style vector (darkness, accent hue on the color wheel weighted by saturation, radius, density, serif headlines), computed the same way from taste tokens and from a captured page; cosine similarity picks the taste. Explainable and needs no model. Text and image embeddings can replace it once the Explorer stores them for pages.
- D-press-03 Cache hits do not count against the daily free press limit (they cost nothing). Anonymous identity is the union of a daily-rotating hashed cookie id and hashed IP: a press counts if either matches.
- D-press-04 Visitors may only queue presses; scores, images and costs are written by the server role. Hashed visitor ids are not selectable by anon or authenticated roles (column grants).
- D-press-05 Default global AI budget is 2,000 cents per UTC day (PRESS_AI_BUDGET_CENTS); estimated 12 cents per live press; fallback is the rule-only score plus the template reprint.
- D-press-06 Press keeps its own media route at /press/media rather than main's /media: it hides private screenshot uploads (press/uploads/) and serves reprint HTML with a sandbox CSP. Requested main to block press/uploads/ in /media too.
- D-press-07 Share cards render with next/og in Fraunces (woff copy in lib/press/fonts) and Geist for body text, because Bricolage ships here only as woff2, which satori cannot read. Cards are always light so they read in every feed.
- D-press-08 /dna lookup posts to a route handler (/dna/go) that answers with a real 303. The root loading.tsx makes pages stream, so redirect() inside a page becomes a client-side refresh.
- D-press-09 The lane does not create the phase-2 or phase-3 git tags or the phase videos; main tags after it merges and re-runs the gate specs (section 41: main re-checks gates).
- D-press-10 Taste DNA palette roles are chosen for readability: ink and muted must reach 4.5:1 and 2.5:1 on the canvas, and a surface must sit within 1.35:1 of it. White hero text and dark footer bands no longer pose as ink and surface.
- D-press-11 No model keys exist in this build, so the phase 3 gate (e2e/gates/phase3.spec.ts) seeds a clearly labeled fixture pilot month (20 briefs, fixture model names, curator votes) into the local test database only and removes it afterwards. No fixture data is ever written to a shared or production database, and /benchmark shows "The first leaderboard is on its way" until a real month closes. To publish the real first leaderboard: set ANTHROPIC_API_KEY (and BENCHMARK_PROVIDERS for other models), run `tsx apps/workers/src/benchmark/cli.ts run`, let curators vote in the pilot, then `cli.ts close --month YYYY-MM` (or let the hourly `tick` do it).

## Phase review (senior designer and engineer)

Five weakest things found after phase 2 and 3, top three fixed:

1. Fixed: the result page scrolled sideways at 390px (grid tracks grew to a wide child's min-content width).
2. Fixed: Taste DNA labeled white hero text and a dark footer as ink and surface; roles now follow contrast with the canvas (D-press-10), with a test.
3. Fixed: the reprint's "inspired by" label was position: fixed, so it floated mid-page in full-page captures and the slider; it now sits in the page flow after the footer.
4. Logged: the Copy prompt status line reserves space under the button even when empty, leaving a visible gap in the score panel.
5. Logged: with left-aligned reprints the slider's default 50% shows a mostly empty "after" half; consider starting at 35% or showing the reprint's hero first.

Also open: Lighthouse was not run in this lane (no local install); the shared /media route has its own "trace the whole project" build warning (request filed).


- Phase 2 gate green on lane/press: `e2e/gates/phase2.spec.ts` (press about 3.5 s on the fixture site, X card 1200x628 PNG about 200 KB). Run the press e2e with: fixture site on 127.0.0.1:4599, worker running, web on 3003 with PRESS_ALLOW_HOSTS=127.0.0.1 PRESS_DNA_BASE_URL=http://127.0.0.1:4599/, then `cd e2e && npx playwright test -c press/playwright.config.ts`.
- Not run in this lane: Lighthouse (no local Lighthouse install; main runs it in CI). Logged for main.
- Still waiting on main: auth helper (viewer.ts stays a dev-cookie stub), shared taste rules, shared safe fetch.
