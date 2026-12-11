# 1press progress

Live preview: not deployed yet (no Vercel/Fly tokens; see docs/SETUP.md). Updated 2026-12-11.

Resume rule: start at the first unchecked task. Task details are in docs/PLAN.md.

## Next steps

0. PARALLEL BUILD: read CLAUDE.md section 41 first. Main owns untagged tasks only; merge lane/* branches after every task.
1. Main is done with phases 1 and 5 (tags phase-1, phase-5) and tagged phase-8 after re-running its gate on main. press, tools and community lanes are DONE and merged.
2. Blocked, needs a human:
   - lane/mcp (P7-03, P7-04, P7-06 and /docs/mcp, /docs/api, /docs/cli) cannot merge in main's sandbox: it refuses to write plugins/1press/.mcp.json. Run `git merge --no-edit lane/mcp` once without that restriction, then typecheck, test and remove PENDING_MERGE from e2e/tests/info.spec.ts.
   - P1-36 Deploy: no VERCEL_TOKEN or FLY_API_TOKEN. With tokens: `bash scripts/deploy.sh`. Without: `ONEPRESS_TUNNEL=1 bash scripts/deploy.sh` on a build VM only (it publishes the local server).
2.0 Done on main (2026-12-11, late): merged lane/design twice (43a brand layer, hand-drawn illustration set). Fixed after merge: unused import and prettier on home, hero install check mark uses --success (axe found #3fb950 at 2.3:1), 390px fold test checks the 43a hero actions (D-50). Turbo 32/32, prettier clean, e2e home/info/linkgraph 14/14. lane/mcp merge retried: still refused by the sandbox on plugins/1press/.mcp.json (an MCP config that can run code, so it is not bypassed); partial files removed. Waiting on lanes: engine (P4-12, P4-13), design.DONE, skill.DONE (section 44, on lane/mcp), sources.DONE (section 45, lane/sources not created yet). REPORT.md (F-02) waits for all of them.
2a. Done on main (2026-12-11 night): merged lane/design (Mobbin-style home, top bar, screen cards; token test follows the new #121212 dark canvas and 28px tiles). Fixed what the merge broke: new /flows index for the Flows tab (was a 404), home e2e follows the new press strip, home index hidden under 640px so the press strip stays above the fold at 390px, /press and /dna now link recent public presses and DNA cards so every sitemap URL stays within 3 clicks of home. Turbo 32/32, prettier clean, e2e home/info/linkgraph 14/14; press e2e needs a server that allows the 127.0.0.1 fixture (lane 3003 or production 3100 with the press env), not the plain dev server. lane/mcp merge still refused by the sandbox (plugins/1press/.mcp.json), partial files removed again. The sandbox also blocks binding and connecting to localhost ports, so dev server, e2e and screenshots run outside it.
2b. Done on main (2026-12-11 evening): Featured candidates on /curate with Make pattern (engine request; tokensFromSystem in @1press/taste/tokens); glossary links in pattern why points; Close-ups of element crops on /ui-elements hubs; press pipeline scores with scoreSample (phase 2 and 3 gates re-run on main: 15/15 with DATABASE_URL on 54322); P7-09 builder-tuned variants for Lovable, v0, Bolt, Replit (seed patterns reloaded). Full turbo typecheck, lint and test: 32/32; prettier clean. lane/mcp merge retried and still refused by the sandbox (plugins/1press/.mcp.json); the failed attempt's partial files were removed.
2c. Done on main (2026-12-11 afternoon): lane requests for analytics (funnel events wired), pattern comments at /p/<slug>/comments, /submit?url= prefill through sign-in, Taste DNA API card plus POST queue, account nav and /curate links, env docs. Remaining open requests belong to lanes (engine: Featured candidates on /curate, element crops; tools: glossary inline links, status-color contrast; mcp: P7-09 builder variants after its merge).
3. Waiting on lanes: engine P4-12 scale run and P4-13 gate; mcp P7-10 gate. When engine.DONE and mcp.DONE are on main and every gate passes after merge: F-01 time-lapse, F-02 REPORT.md.
4. Environment: dev server on :3000 (`cd apps/web && npx next dev -p 3000`), production build on :3100 (`NEXT_DIST_DIR=.next-build npx next build && npx next start -p 3100`), Rust service on :8787 for the gate and auth e2e. Checks: `pnpm lighthouse`, `pnpm seo:audit` (production), `cd e2e && npx playwright test` (dev), `npx playwright test -c gates/phase1.config.ts`.

## Phase 1. Wedge

- [x] P1-01 Monorepo scaffold
- [x] P1-02 Self-check loop runner
- [x] P1-03 Time machine recorder
- [x] P1-04 Web app shell and tokens
- [x] P1-05 UI primitives
- [x] P1-06 Illustrations
- [x] P1-07 Global layout
- [x] P1-08 Schema migrations (phase 1 tables)
- [x] P1-09 Local Postgres and DB client
- [x] P1-10 Row-level security
- [x] P1-11 Taxonomy seed
- [x] P1-12 Taste rules v1
- [x] P1-13 Prompt and token generators
- [x] P1-14 Safe fetch and capture worker [lane: engine]
- [x] P1-15 Job queue [lane: engine]
- [x] P1-16 Analyze and tag [lane: engine]
- [x] P1-17 First 20 apps [lane: engine]
- [x] P1-18 First patterns [lane: engine]
- [x] P1-19 Rust service scaffold [lane: mcp]
- [x] P1-20 Hybrid search [lane: mcp]
- [x] P1-21 Golden search set [lane: mcp]
- [x] P1-22 MCP server [lane: mcp]
- [x] P1-23 REST API, keys and rate limits [lane: mcp]
- [x] P1-24 Search and Cmd+K
- [x] P1-25 Library page
- [x] P1-26 Screen page
- [x] P1-27 Pattern page and Copy prompt
- [x] P1-28 App and flow pages
- [x] P1-29 Home page
- [x] P1-30 Auth and account basics
- [x] P1-31 Submit and curator queue
- [x] P1-32 Docs and info pages (/docs/mcp, /docs/api, /docs/cli come from lane/mcp; that merge is blocked in main's sandbox, see docs/lanes/requests.md)
- [x] P1-33 SEO and metadata baseline
- [x] P1-34 Time machine page
- [x] P1-35 Performance pass
- [ ] P1-36 Deploy
- [x] P1-37 Phase 1 gate

## Phase 2. Press my app

- [x] P2-01 Press data and limits [lane: press]
- [x] P2-02 Tastes [lane: press]
- [x] P2-03 Press pipeline: capture and score [lane: press]
- [x] P2-04 Reprint generation [lane: press]
- [x] P2-05 Screenshot input [lane: press]
- [x] P2-06 Press page and roller animation [lane: press]
- [x] P2-07 Result page [lane: press]
- [x] P2-08 Share cards [lane: press]
- [x] P2-09 Taste DNA [lane: press]
- [x] P2-10 press and check_taste MCP tools [lane: mcp]
- [x] P2-11 Phase 2 gate [lane: press]

## Phase 3. Benchmark

- [x] P3-01 Benchmark schema [lane: press]
- [x] P3-02 Twenty briefs [lane: press]
- [x] P3-03 Runner [lane: press]
- [x] P3-04 Blind voting [lane: press]
- [x] P3-05 Leaderboard [lane: press]
- [x] P3-06 Monthly schedule and report [lane: press]
- [x] P3-07 Phase 3 gate [lane: press]

## Phase 4. Explorer at scale

- [x] P4-01 Discover sources [lane: engine]
- [x] P4-02 Site mapper [lane: engine]
- [x] P4-03 Interaction videos [lane: engine]
- [x] P4-04 Flow detection [lane: engine]
- [x] P4-05 Element crops [lane: engine]
- [x] P4-06 Score stage [lane: engine]
- [x] P4-07 Recrawl and redesign watch [lane: engine]
- [x] P4-08 Mobile capture [lane: engine]
- [x] P4-09 Worker scaling [lane: engine]
- [x] P4-10 Admin dashboard [lane: engine]
- [x] P4-11 Gold set tooling [lane: engine]
- [ ] P4-12 Scale run [lane: engine]
- [ ] P4-13 Phase 4 gate [lane: engine]

## Phase 5. SEO

- [x] P5-01 Hub routes
- [x] P5-02 Titles and descriptions
- [x] P5-03 Structured data
- [x] P5-04 Sitemaps
- [x] P5-05 Alt text and OG images
- [x] P5-06 Canonicals, noindex and robots
- [x] P5-07 Internal linking and breadcrumbs
- [x] P5-08 Curator intro slots
- [x] P5-09 Revalidation on data change
- [x] P5-10 Phase 5 gate

## Phase 6. Creators

- [x] P6-01 Creator schema [lane: community]
- [x] P6-02 Profile page [lane: community]
- [x] P6-03 Applications and invites [lane: community]
- [x] P6-04 Studio for patterns [lane: community]
- [x] P6-05 Design systems [lane: community]
- [x] P6-06 Exports [lane: community]
- [x] P6-07 Fork and remix [lane: community]
- [x] P6-08 Creator analytics [lane: community]
- [x] P6-09 Notifications [lane: community]
- [x] P6-10 Claiming [lane: community]
- [x] P6-11 Phase 6 gate [lane: community]

## Phase 7. Distribution

- [x] P7-01 OAuth 2.1 [lane: mcp]
- [x] P7-02 Workspace and get_my_system [lane: mcp]
- [ ] P7-03 Claude skill [lane: mcp]
- [ ] P7-04 Claude Code plugin [lane: mcp]
- [x] P7-05 ChatGPT app [lane: mcp]
- [ ] P7-06 Editor and agent installs [lane: mcp]
- [x] P7-07 npm CLI [lane: mcp]
- [x] P7-08 Browser extension [lane: mcp]
- [x] P7-09 Prompt variants for app builders [lane: mcp]
- [ ] P7-10 Phase 7 gate [lane: mcp]

## Phase 8. Tools and Learn

- [x] P8-01 Color palette tool [lane: tools]
- [x] P8-02 Contrast checker [lane: tools]
- [x] P8-03 Type scale [lane: tools]
- [x] P8-04 Spacing and radius [lane: tools]
- [x] P8-05 Icon picker [lane: tools]
- [x] P8-06 Logo starter [lane: tools]
- [x] P8-07 Screenshot to tokens [lane: tools]
- [x] P8-08 Taste checker and roast mode [lane: tools]
- [x] P8-09 System exporter [lane: tools]
- [x] P8-10 Tool saves [lane: tools]
- [x] P8-11 Lessons infrastructure [lane: tools]
- [x] P8-12 First lessons [lane: tools]
- [x] P8-13 Progress, badges and drills [lane: tools]
- [x] P8-14 Glossary [lane: tools]
- [x] P8-15 Phase 8 gate [lane: tools]

## Phase 9. Community

- [x] P9-01 Votes and saves everywhere [lane: community]
- [x] P9-02 Trending [lane: community]
- [x] P9-03 Comments and reports [lane: community]
- [x] P9-04 Follows and feed [lane: community]
- [x] P9-05 Collections [lane: community]
- [x] P9-06 Weekly breakdowns [lane: community]
- [x] P9-07 Lifecycle emails [lane: community]
- [x] P9-08 Community policy [lane: community]
- [x] P9-09 Analytics and privacy [lane: community]
- [x] P9-10 Phase 9 gate [lane: community]

## Phase 10. Brand builder

- [x] P10-01 Brief and taste picks [lane: community]
- [x] P10-02 Generation [lane: community]
- [x] P10-03 Refine [lane: community]
- [x] P10-04 Ship [lane: community]
- [x] P10-05 Phase 10 gate [lane: community]

## Finish

- [ ] F-01 Full build time-lapse
- [ ] F-02 Report
