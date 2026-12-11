# Lane: community

Worktree ~/1press-lanes/community, branch lane/community, dev port 3005. Owns phases 6 (Creators), 9 (Community) and 10 (Brand builder). Task details are in docs/PLAN.md.

## Checklist

### Phase 6. Creators
- [x] P6-01 Creator schema
- [x] P6-02 Profile page
- [x] P6-03 Applications and invites
- [ ] P6-04 Studio for patterns
- [ ] P6-05 Design systems
- [ ] P6-06 Exports
- [ ] P6-07 Fork and remix
- [ ] P6-08 Creator analytics
- [ ] P6-09 Notifications
- [ ] P6-10 Claiming
- [ ] P6-11 Phase 6 gate

### Phase 9. Community
- [ ] P9-01 Votes and saves everywhere
- [ ] P9-02 Trending
- [ ] P9-03 Comments and reports
- [ ] P9-04 Follows and feed
- [ ] P9-05 Collections
- [ ] P9-06 Weekly breakdowns
- [ ] P9-07 Lifecycle emails
- [ ] P9-08 Community policy
- [ ] P9-09 Analytics and privacy
- [ ] P9-10 Phase 9 gate

### Phase 10. Brand builder
- [ ] P10-01 Brief and taste picks
- [ ] P10-02 Generation
- [ ] P10-03 Refine
- [ ] P10-04 Ship
- [ ] P10-05 Phase 10 gate

## Local environment

- Install: `PATH=/Users/den/1press/.bin/pnpm/bin:$PATH pnpm install` (needs to run outside the sandbox: a dependency ships a `.idea` folder).
- Postgres for this lane: `ln -sfn /Users/den/1press/.bin/pgext .bin/pgext && PGPORT_LOCAL=54335 bash scripts/pg.sh start`.
- Tests: `DATABASE_URL=postgres://postgres@127.0.0.1:54335/onepress TEST_DATABASE_ADMIN_URL=$DATABASE_URL pnpm test`.

## Layout of lane code

- `packages/community/src/*`: pure logic (badges, exports, token schema, analytics, notifications, claims, trending, emails, brand generators) with vitest tests in `packages/community/test`.
- `packages/db/migrations/<UTC>_community_*.sql`: new migrations only.
- `apps/web/app/<route>/` for routes this lane owns: creators, u (profiles, see D-community-01), studio, systems, s, collections, weekly, me/... subroutes owned by this lane, brand, guidelines/conduct.
- `apps/web/components/community/*` and `apps/web/lib/community/*` for lane-only UI and server helpers.

## Decisions (lane)

- D-community-02 New versions of an approved public system publish directly (versioned, credited); curators can unpublish. Brand-new systems still need a curator (section 19).
- D-community-03 Trending: pull 1, save 2, vote 1.5 x value, half-life 48 h, 7-day window (packages/community/src/trending.ts).
- D-community-04 New-follower notifications are in-app only; other kinds email unless unsubscribed (per kind or 'all'). Unsubscribe tokens are HMAC and never expire; rotating the secret revokes all.
- D-community-05 `pulls_fill_creator` trigger fills pulls.creator_id from creator_for_item() when a writer leaves it empty, so claims and creators get credit from every channel.
- D-community-06 Creator review lives at /creators/review (curator only) until main links it from /curate.
- D-community-01 Profiles live at `/u/[handle]`; Next.js reserves `@` folder names for parallel routes. A rewrite `/@:handle -> /u/:handle` is requested from main (docs/lanes/requests.md). Links render as `/@handle`.

## Notes and next steps

### Status (2026-12-11)
- Done and committed: all lane logic and SQL (creators, systems/exports/forks, analytics, notifications, claims, trending, members guards, GDPR, brand generators, emails), P6-01 to P6-03 UI.
- In flight (4 subagents, uncommitted until the lead reviews): systems UI (/systems, /s/[slug], export, /studio/systems/*), studio + analytics + notifications + outbox + lifecycle + claims (/studio, /studio/review, /studio/analytics, /me/notifications, /unsubscribe, /claim), community (SaveButton/VoteButton/Comments, /feed, /collections, /me/collections, /weekly, /community/*, /featuring-log, /me/privacy, analytics events), brand builder (/brand, /brand/[id], PDF sheet, gate phase10 spec).
- Next for the lead: review each agent's diff, run tsc/eslint/vitest/e2e, screenshot and fix, commit per task, tick P6-04..P6-10, P9-01..P9-09, P10-01..P10-04; call seedWeekly from seed.ts; then gates P6-11 (e2e/community/gates/phase6.spec.ts: invite, publish system, pull via copy and MCP (insert pull source mcp through log_system_pull), see pulls in analytics), P9-10 (send first weekly to outbox), P10-05; senior review per phase (5 weakest, fix top 3, log rest in docs/IMPROVEMENTS.md with lane prefix); tag phase-6/9/10 locally; write docs/lanes/community.DONE.

- e2e: `cd e2e && pnpm exec playwright test -c community/playwright.config.ts` (dev server on 3005, seed loaded: `pnpm --filter @1press/community seed`).
- apps/web/app/layout.tsx is a LOCAL STUB (fonts + tokens) that must never be committed; delete it before `git merge main` once main has a root layout.
- Screenshots: `WIDTHS=1440,390 node scripts/community/shots.mjs /u/mira` (SESSION_COOKIE env for signed-in pages).

- Main has not landed the web shell (root layout, nav) yet. Build logic and migrations first; pages use tokens.css variables and wait for the shell.
