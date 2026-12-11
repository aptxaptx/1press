# Lane: tools

Worktree ~/1press-lanes/tools, branch lane/tools, dev port 3004. Owns phase 8 (Tools and Learn).
Tick tasks here only, never in docs/PROGRESS.md.

## Tasks

- [ ] P8-01 Color palette tool
- [ ] P8-02 Contrast checker
- [ ] P8-03 Type scale
- [ ] P8-04 Spacing and radius
- [ ] P8-05 Icon picker
- [ ] P8-06 Logo starter
- [ ] P8-07 Screenshot to tokens
- [ ] P8-08 Taste checker and roast mode
- [ ] P8-09 System exporter
- [ ] P8-10 Tool saves
- [ ] P8-11 Lessons infrastructure
- [ ] P8-12 First lessons
- [ ] P8-13 Progress, badges and drills
- [ ] P8-14 Glossary
- [ ] P8-15 Phase 8 gate

## Layout

- `packages/tools` (@1press/tools): all tool logic, exporters, prompts, checker, lessons parser, glossary, drills/streak. Pure TypeScript, vitest.
- `packages/tools/content/lessons/<track>/<slug>.md`: lessons (see D-tools-01).
- Web routes (apps/web/app): `tools/`, `tools/[tool]/`, `check/`, `learn/`, `learn/[track]/[slug]/`, `glossary/[term]/`.

## Decisions

See docs/DECISIONS.md entries D-tools-*.

## Notes and next steps

- pnpm: copy `/Users/den/1press/.bin/pnpm` to `.bin/pnpm` and put `.bin/pnpm/bin` on PATH; `pnpm install` must run outside the sandbox (a dependency writes a .idea folder).
