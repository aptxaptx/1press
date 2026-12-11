# Lane: engine

Worktree ~/1press-lanes/engine, branch lane/engine, dev port 3001. Owns P1-14 to P1-18 and phase 4 (Explorer). Task details in docs/PLAN.md.

## Checklist

### Phase 1
- [ ] P1-14 Safe fetch and capture worker
- [x] P1-15 Job queue
- [ ] P1-16 Analyze and tag
- [ ] P1-17 First 20 apps
- [ ] P1-18 First patterns

### Phase 4
- [x] P4-01 Discover sources
- [ ] P4-02 Site mapper
- [ ] P4-03 Interaction videos
- [ ] P4-04 Flow detection
- [ ] P4-05 Element crops
- [ ] P4-06 Score stage
- [ ] P4-07 Recrawl and redesign watch
- [ ] P4-08 Mobile capture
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

## Next steps

Start P1-14.
