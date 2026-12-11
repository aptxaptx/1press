# Lane: tools

Worktree ~/1press-lanes/tools, branch lane/tools, dev port 3004. Owns phase 8 (Tools and Learn).
Tick tasks here only, never in docs/PROGRESS.md.

## Tasks

- [x] P8-01 Color palette tool
- [x] P8-02 Contrast checker
- [x] P8-03 Type scale
- [x] P8-04 Spacing and radius
- [x] P8-05 Icon picker
- [x] P8-06 Logo starter
- [x] P8-07 Screenshot to tokens
- [x] P8-08 Taste checker and roast mode
- [x] P8-09 System exporter
- [x] P8-10 Tool saves
- [x] P8-11 Lessons infrastructure
- [x] P8-12 First lessons
- [x] P8-13 Progress, badges and drills
- [x] P8-14 Glossary
- [x] P8-15 Phase 8 gate

## Layout

- `packages/tools` (@1press/tools): all tool logic, exporters, prompts, checker, lessons parser, glossary, drills/streak. Pure TypeScript, vitest.
- `packages/tools/content/lessons/<track>/<slug>.md`: lessons (see D-tools-01).
- Web routes (apps/web/app): `tools/`, `tools/[tool]/`, `check/`, `learn/`, `learn/[track]/[slug]/`, `glossary/[term]/`.

## Decisions

See docs/DECISIONS.md entries D-tools-*.

## Status

All tasks ticked on lane/tools (2026-12-11). Gate: `cd e2e && npx playwright test -c tools/playwright.config.ts` (29 tests: phase 8 gate 16, /check 4, Learn 9) green against the lane dev server on 3004. Package: 269 vitest tests. `next build` clean apart from main's lib/media.ts warning (requests.md). Tag `phase-8` is left to main after merge.

## Review (phase 8, senior designer and engineer)

Five weakest things found:
1. Ramp swatch labels at the middle step failed 4.5:1 (fixed: fall back to pure black or white).
2. Lesson Do label used --success text at 4.33:1 (fixed: ink text with a colored dot; token fix requested from main).
3. Logo starter "slashed initial" read like a "no" sign (fixed: knocked-out initial on a tile). Also the registry claimed "Browser + AI" for it (fixed: "Browser").
4. Screenshot to tokens guesses only color, not type and spacing; Claude vision is not wired (logged, D-tools-06).
5. The taste checker has no AI review of a rendered screenshot yet (section 13); it waits for the worker capture from main/engine (D-tools-05).

## Follow-ups (not blocking)

- Claude vision for screenshot to tokens behind ANTHROPIC_API_KEY with an explicit opt-in.
- AI review in /check once the shared capture worker lands; URL checks then score the render instead of HTML.
- Drill pairs from curated library screens (drills table) instead of the 12 built-in pairs.
- "My system" in the fix prompt reads browser parts only; read the member's workspace system once P6 lands.
- Fold the lane exporters into P6-06 at merge (D-tools-03).

## Notes and next steps

- pnpm: copy `/Users/den/1press/.bin/pnpm` to `.bin/pnpm` and put `.bin/pnpm/bin` on PATH; `pnpm install` must run outside the sandbox (a dependency writes a .idea folder).
