# Lane: press

Owns phase 2 (except P2-10) and phase 3. Worktree ~/1press-lanes/press, branch lane/press, dev port 3003.
Task details: docs/PLAN.md. Tick tasks here, never in docs/PROGRESS.md.

## Phase 2. Press my app

- [ ] P2-01 Press data and limits
- [ ] P2-02 Tastes
- [ ] P2-03 Press pipeline: capture and score
- [ ] P2-04 Reprint generation
- [ ] P2-05 Screenshot input
- [ ] P2-06 Press page and roller animation
- [ ] P2-07 Result page
- [ ] P2-08 Share cards
- [ ] P2-09 Taste DNA
- [ ] P2-11 Phase 2 gate

## Phase 3. Benchmark

- [ ] P3-01 Benchmark schema
- [ ] P3-02 Twenty briefs
- [ ] P3-03 Runner
- [ ] P3-04 Blind voting
- [ ] P3-05 Leaderboard
- [ ] P3-06 Monthly schedule and report
- [ ] P3-07 Phase 3 gate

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

## Notes and next steps

- Waiting on main: web shell (P1-04 to P1-07), taste rules v1 (P1-12). Engine: safe fetch and capture (P1-14). Until they land, the press lane uses local stubs in its own folders (see requests.md).
