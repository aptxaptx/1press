# 1press build plan

Source of truth: CLAUDE.md. This plan breaks section 34 into tasks of under 2 hours each.
Every task lists what it delivers (Do), when it counts as done (Accept) and the test that proves it (Test).
Task ids are stable; docs/PROGRESS.md mirrors them as a checklist. Defaults are recorded in docs/DECISIONS.md.

Conventions for every task:

- Run the self-check loop (CLAUDE.md section 36) via `pnpm check` before checking a task off. Steps whose tooling does not exist yet print SKIP with a reason, never silently pass.
- Write the page being worked on to docs/LIVE_URL; keep the dev server on port 3000.
- Commit after every working edit; after each task: update PROGRESS.md and CHANGELOG.md, run `pnpm timemachine:record <task-id>`, push if a remote exists.
- Pages: screenshot at 390, 768 and 1440px in light and dark; review against section 30 and the taste standard (section 5).
- Missing keys: feature flag + mock, listed in docs/SETUP.md.

Estimates are agent working time. Wall-clock jobs (crawls, benchmark runs) run in the background.

---

## Phase 1. Wedge

Done when: a visitor finds a great pricing page in under 10 seconds and pulls it into Claude Code through the MCP.

### Foundation

### P1-01 Monorepo scaffold
- Do: pnpm workspaces + Turborepo with apps/web, apps/workers, services/mcp, packages/db, packages/ui, packages/taste, e2e, docs. Shared tsconfig (strict), ESLint flat config, Prettier, .editorconfig, .nvmrc (Node 24). Root scripts: dev, build, lint, typecheck, test, check.
- Accept: `pnpm install`, `pnpm lint`, `pnpm typecheck`, `pnpm test` all exit 0 on the empty packages. No Tailwind dependency anywhere.
- Test: `pnpm check` green; a lint script `scripts/no-tailwind.sh` fails if tailwind appears in any package.json or CSS.
- Est: 1h

### P1-02 Self-check loop runner
- Do: `scripts/check.sh` runs the 8 steps of section 36 in order (types/lint/format, vitest, DB migrations + RLS tests, Playwright, screenshots, axe, Lighthouse, prod build), printing PASS/FAIL/SKIP per step and exiting non-zero on any FAIL. `.github/workflows/check.yml` runs the same script.
- Accept: script runs end to end on the scaffold; SKIP reasons printed for steps without code yet.
- Test: `bash scripts/check.sh` exits 0; deliberately broken lint makes it exit 1 (verified once, then reverted).
- Est: 1h

### P1-03 Time machine recorder
- Do: `scripts/timemachine/record.ts` (Playwright + sharp) screenshots home, library, pattern, press, systems plus changed pages at 1440 and 390px as WebP into `timemachine/<timestamp>-<task-id>/` with meta.json (commit, phase, task, summary, files touched, test results, Lighthouse, taste score, preview URL). `notes.json` updater for frames. `scripts/live-url.sh <path>` writes docs/LIVE_URL.
- Accept: running the recorder against the dev server creates a complete step folder; missing pages are recorded as skipped, not errors.
- Test: vitest for meta.json builder and notes.json merge; one real recording.
- Est: 1.5h

### P1-04 Web app shell and tokens
- Do: Next.js App Router in apps/web (TypeScript strict, server components default). `tokens.css` with every section 30 token for light and dark (prefers-color-scheme plus `data-theme` override), type scale 14/16/20/28/40/56, radius, shadow, spacing, motion tokens. Self-hosted subset fonts (Fraunces 500, Bricolage Grotesque, JetBrains Mono) preloaded with matched fallbacks. CSS Modules only.
- Accept: blank page renders in both themes with correct canvas, ink and fonts; no layout shift from fonts.
- Test: vitest asserts tokens.css contains the exact section 30 hex values; Playwright screenshot of both themes; production build passes.
- Est: 1.5h

### P1-05 UI primitives
- Do: packages/ui with Button (violet pill primary, secondary, ghost), Input, SearchField with Cmd+K hint, Tag pill, Card, CodeBlock with copy, Toast, Dialog, Tabs, Tooltip, Menu (Radix primitives), Skeleton, Table, VisuallyHidden. A noindex `/dev/ui` page shows every component in every state.
- Accept: 44px targets, visible accent focus rings, 4.5:1 contrast in both themes, reduced-motion respected.
- Test: vitest + Testing Library for keyboard and aria behaviour; axe on /dev/ui with zero serious issues.
- Est: 2h

### P1-06 Illustrations
- Do: original navy and violet line SVGs: the little press mascot, the roller, an empty state, an error state, a loading state. React components with title/aria.
- Accept: consistent stroke weight, both themes readable, no Fly.io artwork reused.
- Test: render tests; visual review screenshot on /dev/ui.
- Est: 1.5h

### P1-07 Global layout
- Do: top bar (Library, Press, Systems, Learn, Tools, violet Press my app pill on the right, search field with Cmd+K), mobile menu, footer with legal links, theme toggle, skip link, 404 and error pages with illustrations.
- Accept: works at 390, 768, 1440 in both themes; keyboard-only navigable.
- Test: Playwright navigation test at three widths; axe on 404.
- Est: 1.5h

### Data

### P1-08 Schema migrations (phase 1 tables)
- Do: SQL migrations in packages/db/migrations for profiles, apps, app_versions, screens, flows, element_crops, patterns, systems, system_versions, pulls, saves, votes, submissions, taxonomy, search_queries, explorer_jobs, api_keys, reports, takedown_requests. created_at/updated_at triggers, FTS tsvector columns, pgvector columns (text 384, image 512), indexes (GIN, HNSW).
- Accept: migrations apply cleanly from empty and are idempotent through a migrations table.
- Test: vitest applies all migrations to a fresh PGlite and checks every table and index exists.
- Est: 2h

### P1-09 Local Postgres and DB client
- Do: PGlite with the vector extension, an `auth` shim schema (auth.uid(), auth.role(), auth.jwt() from request.jwt.claims) matching Supabase, `pnpm db:dev` serving it over the Postgres wire protocol on port 54329 via pglite-socket. packages/db exports a typed client (postgres.js) that targets Supabase when DATABASE_URL is set, otherwise the local server.
- Accept: web, workers and the Rust service can all connect to the same local database.
- Test: vitest boots PGlite, migrates, inserts and reads a screen; a psql-protocol smoke test from Node.
- Est: 1.5h

### P1-10 Row-level security
- Do: RLS on every table: visitors read published items; members write their own rows; only curators approve; only admins change roles. Helper `with_role(role, uid)` for tests.
- Accept: every table has RLS enabled and at least one policy; no table readable by anon unless published.
- Test: RLS suite as anon, member, other member, curator, admin covering read, insert, update, delete per table; a meta-test fails if any table lacks RLS.
- Est: 2h

### P1-11 Taxonomy seed
- Do: one taxonomy seed with 60+ screen types, 100+ UI elements, 30+ flow types, styles and categories, with slugs and parents.
- Accept: counts meet the spec; slugs lowercase and unique per kind.
- Test: vitest counts and uniqueness.
- Est: 1h

### Taste engine

### P1-12 Taste rules v1
- Do: packages/taste pure functions over a page sample (computed styles, text, element boxes): type size count, font families, weights, color count and hues, accent count, spacing grid, radius, shadows, contrast (WCAG), touch targets, emoji icons, hype copy words, eyebrow labels, decorative gradients. Returns score 0 to 100 and marks with severity and /learn slug.
- Accept: each rule documented with the standard line it enforces.
- Test: vitest with passing and failing fixtures per rule.
- Est: 2h

### P1-13 Prompt and token generators
- Do: generate a pattern's Copy prompt and variants for Claude Code, Cursor, Lovable, v0 and Bolt from tokens, why points and structure; token formatters (CSS variables, JSON) with credit line.
- Accept: every output names the source and links back to 1press.
- Test: vitest snapshots per variant; credit line present in all outputs.
- Est: 1.5h

### Capture pipeline

### P1-14 Safe fetch and capture worker
- Do: apps/workers URL guard (http(s) only, DNS resolve and block private, loopback, link-local and metadata ranges, re-check after redirects, size and time limits), robots.txt check, per-host rate limit. Playwright capture at 390/768/1440 in light and dark, full page plus viewport, WebP thumbnails at fixed sizes, computed-style samples and DOM outline. Storage adapter: R2 when keys exist, else `./storage` served by the web app.
- Accept: capture of a public page yields 6 images and a style sample; blocked URLs are refused with a reason.
- Test: vitest for URL guard (private IPs, redirects to private, IPv6, decimal IP tricks) and robots parsing; integration capture of a local fixture page.
- Est: 2h

### P1-15 Job queue
- Do: Queue interface with an Upstash Redis driver and a Postgres driver (explorer_jobs, SKIP LOCKED) used when Redis keys are missing. Idempotency keys, retries with backoff, dead-letter state, cost and timing recorded per job.
- Accept: a failing job retries 3 times and lands in dead-letter; a duplicate enqueue is a no-op.
- Test: vitest on the Postgres driver for retry, dead-letter and idempotency.
- Est: 1.5h

### P1-16 Analyze and tag
- Do: design-system extraction from computed CSS (palette, fonts, type scale, spacing, radius, shadows, components) into app_versions.design_system. Tagging with Claude (cheap model) for screen type, UI elements, alt text and summary when ANTHROPIC_API_KEY exists, else a heuristic tagger from DOM headings, text and structure. OCR text from the DOM for web. Local embeddings with transformers.js (text MiniLM 384, image CLIP 512).
- Accept: every captured screen gets type, elements, colors, alt text, OCR text and both embeddings; low-confidence tags flagged for curators.
- Test: vitest for token extraction on fixtures and heuristic tagger determinism; embedding dimension checks.
- Est: 2h

### P1-17 First 20 apps
- Do: seed script runs Discover-lite (static list from section 21) through capture, analyze, score and publish for 20 apps using their public pages (home, pricing, features, product, changelog, sign-in and sign-up entry pages, docs). Flows assembled from public page sequences (pricing to checkout entry, sign-up start, onboarding marketing). Screens published with the auto-captured label.
- Accept: at least 20 apps, 200 screens, 20 flows and 10 pricing pages in the database, every screen credited.
- Test: `pnpm seed:verify` asserts counts, credit fields and image files exist.
- Est: 2h (crawl runs in background)

### P1-18 First patterns
- Do: curate 30 patterns from the best screens (10 pricing pages first): title, 3 to 5 why points with principle slugs, tokens, prompt and variants, rubric scores. Featured ones get 3 annotated callouts.
- Accept: every pattern meets section 5 (featured average 4 or more).
- Test: vitest data check over seed patterns (why count, rubric range, prompt variants present, credit).
- Est: 2h

### Rust service

### P1-19 Rust service scaffold
- Do: services/mcp with axum, tokio, sqlx (Postgres), moka cache, tracing JSON logs, config from env, /health, graceful shutdown, Dockerfile (small, multi-stage), fly.toml (two regions, scale to zero), Sentry when DSN exists.
- Accept: `cargo run` serves /health against the local database.
- Test: cargo test for health and config; clippy and rustfmt clean.
- Est: 1.5h

### P1-20 Hybrid search
- Do: search over screens and patterns combining Postgres full-text, trigram, text-embedding cosine (pgvector) and filters (platform, screen type, element, flow type, category, style, color, app, date), fused with reciprocal rank fusion and a taste-score prior. Query embedding with fastembed (same MiniLM model as ingestion); FTS-only fallback if the model cannot load. Responses cached in moka; a Server-Timing header reports service time.
- Accept: p95 under 150 ms on seed data locally; filtered queries return only matching items.
- Test: cargo tests for fusion and filters on a seeded database.
- Est: 2h

### P1-21 Golden search set
- Do: 200 real-style queries ("dark pricing page with yearly toggle", "onboarding with progress bar") with relevance judgments over seed data; eval script for precision at 10 and zero-result rate; zero-result queries logged to search_queries for the Explorer backlog.
- Accept: P@10 at least 0.6 and zero-result rate at most 5% on seed data.
- Test: `pnpm search:eval` with thresholds; runs in the check loop.
- Est: 2h

### P1-22 MCP server
- Do: rmcp streamable HTTP at /mcp with search_screens, search_patterns, get_pattern, search_systems, get_system (Explorer-extracted systems in phase 1), get_principle. Read-only annotations, credit and link back in every result, pulls logged in batches every few seconds with source mcp and client from the user agent or clientInfo.
- Accept: Claude Code can add the server with one command and call every tool.
- Test: cargo tests per tool handler; e2e test with the official MCP TypeScript client listing tools and calling search_patterns then get_pattern.
- Est: 2h

### P1-23 REST API, keys and rate limits
- Do: /v1 REST mirror of the tools, OpenAPI via utoipa served at /v1/openapi.json, hashed API keys (SHA-256 with pepper, prefix lookup), anonymous low rate limit and higher keyed limit (governor), p95 targets measured.
- Accept: anonymous calls beyond the limit get 429 with Retry-After; keyed calls are attributed.
- Test: cargo tests for key hashing, auth and rate limiting.
- Est: 1.5h

### Web pages

### P1-24 Search and Cmd+K
- Do: Cmd+K dialog on every page with results as you type (debounced, abortable, keyboard navigation, recent queries), backed by the Rust /v1/search through a Next.js route with edge caching. Fallback to Postgres FTS from Node when the Rust service is down.
- Accept: results appear as you type; service time under 100 ms on seed data.
- Test: Playwright types "pricing" and sees pricing screens; keyboard selection opens the item; axe on open dialog.
- Est: 2h

### P1-25 Library page
- Do: /library with edge-to-edge virtualized grid, hover preview, filters (platform, screen type, element, flow type, category, style, color, app), sort (relevance, trending, new, most pulled), group by app or flow, URL-synced state, prefetched next page, blurred placeholders and fixed aspect ratios.
- Accept: filtering is instant and shareable by URL; CLS under 0.05.
- Test: Playwright filter journey; Lighthouse on /library.
- Est: 2h

### P1-26 Screen page
- Do: /screens/[id] with large image, app credit, platform, type, elements, colors, OCR text, related screens, links to app and flow, Copy prompt, save and report.
- Accept: every element listed links to its hub or filtered library view.
- Test: Playwright open from library; axe.
- Est: 1.5h

### P1-27 Pattern page and Copy prompt
- Do: /p/[slug] per section 10: large screenshot, 3 to 5 why points linked to /learn, tokens as swatches and JSON, Copy prompt with tabs for Claude Code, Cursor, Lovable, v0 and Bolt, MCP snippet, credit, related, save, vote, share, report, pull count. Copy logs a pull (source copy, anonymous when signed out) with an optimistic toast.
- Accept: copying writes exactly one pulls row and the count updates.
- Test: Playwright copy journey asserts the pulls row; vitest for pull logging handler.
- Est: 2h

### P1-28 App and flow pages
- Do: /a/[slug] (screens, flows, patterns, design system summary, capture history link), /a/[slug]/history (versions over time), /flows/[slug] (ordered strip with step notes).
- Accept: all three render from seed data with credit and auto-captured labels.
- Test: Playwright smoke on each; axe.
- Est: 2h

### P1-29 Home page
- Do: / with the Press my app field (routes to /press; phase 1 shows the capture-and-score preview that phase 2 completes), trending, featured weekly patterns, featured apps and creators (credited apps until creators exist), MCP install strip.
- Accept: one primary action, value visible above the fold at 390px, LCP under 1.5 s.
- Test: Playwright smoke; Lighthouse on /.
- Est: 2h

### P1-30 Auth and account basics
- Do: Supabase Auth (magic link, Google, GitHub) when keys exist; otherwise a dev magic-link mock that logs the link and sets a signed session cookie with the same claims shape. /signin, /me, /me/saved, /me/keys (create and revoke API keys, shown once).
- Accept: signed-in members can save and create a key; RLS sees the right uid.
- Test: Playwright sign-in with the mock; API key created works against /v1.
- Est: 2h

### P1-31 Submit and curator queue
- Do: /submit for members (URL, screenshots, note). /curate for curators: submissions, Explorer drafts and low-confidence tags; approve, reject with reason, request changes, feature, edit tags. Role-guarded server actions.
- Accept: a submission approved by a curator appears in the library.
- Test: Playwright submit then approve then visible; RLS test that a member cannot approve.
- Est: 2h

### P1-32 Docs and info pages
- Do: /docs/mcp (Claude Code, Claude, ChatGPT, Cursor, Windsurf, VS Code, Zed setup), /docs/api, /standard (section 5), /about (support email, logo), /guidelines, /terms, /privacy, /takedown (form writing takedown_requests), /status.
- Accept: copy is plain, short sentences, no hype; every install snippet is tested.
- Test: Playwright smoke; link checker over the site.
- Est: 2h

### P1-33 SEO and metadata baseline
- Do: metadata templates with real data, canonical tags, robots.txt (block /me, /curate, /admin, /api), noindex on search and account pages, basic sitemap.
- Accept: every phase 1 public page has a unique title and description.
- Test: crawler script checks titles, canonicals and robots rules.
- Est: 1h

### P1-34 Time machine page
- Do: /timemachine reading timemachine/ steps and frames: play at 1x, 10x, 60x, scrubber with milestones, side-by-side compare with pixel-diff overlay, filters by phase and page, links to commits and decisions. Public on staging, staff-only and noindex in production.
- Accept: plays the frames recorded so far.
- Test: Playwright plays and scrubs; vitest for frame index parsing.
- Est: 2h

### P1-35 Performance pass
- Do: JS budget under 100 KB on library and pattern pages, image sizes, preloads, prefetch on hover, Lighthouse CI config with section 31 budgets wired into the check loop.
- Accept: Lighthouse budgets pass on /, /library, /p/[slug].
- Test: `pnpm lighthouse` assertions.
- Est: 1.5h

### P1-36 Deploy
- Do: Vercel for web and Fly.io for the Rust service and workers when tokens exist. Otherwise a local production build exposed through a Cloudflare tunnel (install cloudflared if missing), URL written to docs/LIVE.md and the top of PROGRESS.md.
- Accept: the preview URL serves the home page and /mcp.
- Test: curl checks against the preview URL.
- Est: 1h

### P1-37 Phase 1 gate
- Do: done-when e2e: from the home page, a scripted visitor searches "pricing page" and opens a pricing pattern in under 10 seconds; an MCP client (as Claude Code connects) calls search_patterns and get_pattern and receives the prompt with credit; the pull is logged with source mcp. Senior designer and engineer review: list 5 weakest things, fix top 3, log the rest in IMPROVEMENTS.md. Tag `phase-1`, stitch timemachine/phase-1.mp4.
- Accept: gate test green, loop green, review fixes merged.
- Test: `e2e/gates/phase1.spec.ts`.
- Est: 2h

---

## Phase 2. Press my app

Done when: a press returns in under 30 seconds and the share card renders correctly on X.

### P2-01 Press data and limits
- Do: presses table and RLS; cache by URL hash and taste; daily free limit (3 anonymous by hashed IP and cookie, 10 members); global daily AI budget with fallback to cached or rule-only results and an 80% alert; cost per press recorded.
- Accept: the fourth anonymous press in a day gets a friendly sign-up prompt.
- Test: vitest for limit and budget logic; RLS tests.
- Est: 1.5h

### P2-02 Tastes
- Do: token sets for Linear, Stripe, Things and Arc in the spirit of each (credited, labeled inspired by), any public system as a taste, and "surprise me" choosing the best match by embedding similarity.
- Accept: each taste has full tokens and a master prompt.
- Test: vitest validates taste token completeness and surprise-me selection.
- Est: 1.5h

### P2-03 Press pipeline: capture and score
- Do: press job: safe fetch, capture at 1440 and 390, taste rules score and top 5 marks with fixes and /learn links, AI hierarchy review when the key exists.
- Accept: score and marks for a fixture site in under 10 seconds.
- Test: vitest on scoring; integration on fixture site.
- Est: 1.5h

### P2-04 Reprint generation
- Do: extract a content outline (sections, headings, copy, actions; logos and brand images removed), generate a reprint as HTML with the taste tokens (strong Claude model when the key exists, else a deterministic template renderer), render with Playwright, label "inspired by".
- Accept: reprint keeps the page's real content, never reproduces logos.
- Test: vitest outline extraction and logo stripping; snapshot of the template renderer.
- Est: 2h

### P2-05 Screenshot input
- Do: drop a screenshot instead of a URL; vision analysis (Claude when keyed, else palette and layout heuristics) feeds the same pipeline.
- Accept: uploads limited by size and type; result identical in shape to a URL press.
- Test: vitest upload validation; e2e with a fixture image.
- Est: 1.5h

### P2-06 Press page and roller animation
- Do: /press with URL field, drop zone, taste picker, progress states streamed from the job (SSE), the press roller sweep (one purposeful animation, reduced-motion alternative).
- Accept: clear states for queued, capturing, scoring, reprinting, done, failed.
- Test: Playwright press journey on a fixture site; axe.
- Est: 2h

### P2-07 Result page
- Do: /r/[id] with keyboard-accessible before and after slider, score, top 5 marks with fixes, taste tokens, one Copy prompt, share actions; sign-up offer and MCP install after success.
- Accept: works signed out; private results not indexable.
- Test: Playwright slider via keyboard; copy logs a pull.
- Est: 2h

### P2-08 Share cards
- Do: generated cards for X (1200x628), LinkedIn (1200x627) and Instagram (1080x1080) with "pressed on 1press.com"; Open Graph and Twitter meta on /r/[id].
- Accept: X summary_large_image tags valid; images under 1 MB.
- Test: Playwright fetches the card images and checks dimensions; meta tag test.
- Est: 1.5h

### P2-09 Taste DNA
- Do: /dna/[domain] card with palette, type, rhythm and a one-line taste summary, OG image, cached.
- Accept: shareable card for any public domain.
- Test: Playwright on fixture domain; vitest summary generator with mock.
- Est: 1.5h

### P2-10 press and check_taste MCP tools
- Do: Rust tools press(url, taste) and check_taste(code) calling the workers' internal API, with confirmation semantics and rate limits.
- Accept: MCP client gets score, marks, tokens and prompt.
- Test: cargo tests with mocked worker; e2e MCP call.
- Est: 1.5h

### P2-11 Phase 2 gate
- Do: gate e2e: press a fixture site returns in under 30 seconds; share card meta and images valid for X. Review, fix top 3, tag `phase-2`, phase-2.mp4.
- Accept: gate green.
- Test: `e2e/gates/phase2.spec.ts`.
- Est: 1.5h

---

## Phase 3. Benchmark

Done when: the first leaderboard is published with 20 briefs.

### P3-01 Benchmark schema
- Do: benchmark_runs and benchmark_votes with RLS, one vote per voter per pair.
- Test: RLS and uniqueness tests.
- Accept: votes cannot be edited or duplicated.
- Est: 1h

### P3-02 Twenty briefs
- Do: 20 screen briefs (pricing, onboarding, dashboard, settings, checkout and more) in plain language with fixed content.
- Accept: briefs reviewed against the taste standard for neutrality.
- Test: data check (20 briefs, unique slugs).
- Est: 1h

### P3-03 Runner
- Do: for each model and brief, build the screen with and without 1press context (MCP results injected), render to image, store run metadata and cost. Claude live when keyed; other providers behind flags and keys.
- Accept: run is resumable and idempotent.
- Test: vitest with mocked providers.
- Est: 2h

### P3-04 Blind voting
- Do: /benchmark/vote shows random pairs with labels hidden, one vote per pair per voter (cookie plus hashed IP, members weighted equal), abuse limits.
- Accept: labels never leak in markup or network responses before the vote.
- Test: Playwright vote flow; test that the payload hides model identity.
- Est: 1.5h

### P3-05 Leaderboard
- Do: /benchmark with win rates and Wilson intervals per model, with and without 1press lift, methodology, raw data download, monthly archive.
- Accept: numbers reproducible from the raw data.
- Test: vitest stats functions.
- Est: 1.5h

### P3-06 Monthly schedule and report
- Do: cron-triggered monthly run and an Article page for the report.
- Accept: scheduled job documented and idempotent.
- Test: vitest scheduler window logic.
- Est: 1h

### P3-07 Phase 3 gate
- Do: publish the first leaderboard with 20 briefs. Votes come from real voters only; before launch it shows a clearly labeled curator pilot. Review, fix top 3, tag `phase-3`.
- Test: `e2e/gates/phase3.spec.ts`.
- Accept: gate green.
- Est: 1h

---

## Phase 4. Explorer at scale

Done when: 100 apps, about 5,000 screens, under 10% capture failures.

### P4-01 Discover sources
- Do: adapters for Product Hunt, Show HN (HN API), App Store and Google Play charts, Awwwards, SiteInspire, YC launches, user submissions and zero-result searches; priority from popularity and category gaps.
- Accept: daily discover job writes ranked candidates.
- Test: vitest with recorded fixtures per adapter.
- Est: 2h

### P4-02 Site mapper
- Do: map public pages from sitemap and navigation, classify page types, dedupe near-identical pages, respect robots and rate limits.
- Test: vitest on fixture sitemaps and nav trees.
- Accept: per-app page plan capped and prioritized.
- Est: 2h

### P4-03 Interaction videos
- Do: short videos of key interactions (menus, toggles, modals) with Playwright, transcoded to MP4 and WebM.
- Test: integration on fixture page.
- Accept: videos under 2 MB, under 8 seconds.
- Est: 1.5h

### P4-04 Flow detection
- Do: order screens into flows (sign up, onboarding, checkout, cancel) from navigation paths, with step notes.
- Test: vitest on fixture navigation graphs.
- Accept: flows have 3 or more steps and a flow type.
- Est: 1.5h

### P4-05 Element crops
- Do: crop components from DOM boxes (date picker, toast, paywall card), tag, embed, searchable.
- Test: vitest crop math; integration crop count.
- Accept: crops appear in search and on /ui-elements hubs later.
- Est: 1.5h

### P4-06 Score stage
- Do: taste checker plus rubric model per screen; low scores stay reference only.
- Test: vitest thresholds.
- Accept: featured candidates routed to curators.
- Est: 1h

### P4-07 Recrawl and redesign watch
- Do: weekly for top apps, monthly for others; pixelmatch visual diffs, new app_versions, diff summary, Redesign watch post draft for curators.
- Test: vitest diff thresholding with fixture pairs.
- Accept: a changed fixture triggers a version and draft post.
- Est: 2h

### P4-08 Mobile capture
- Do: driver interface for Android Emulator and iOS Simulator (scripted walker for onboarding and main tabs), behind a flag; vision-estimated tokens for mobile.
- Test: vitest on walker logic with a fake driver.
- Accept: runs on a Mac with simulators; skipped with a logged reason elsewhere.
- Est: 2h

### P4-09 Worker scaling
- Do: fly.toml for Playwright workers scaling with queue depth; dead-letter replay tool.
- Test: config lint; replay unit test.
- Accept: documented deploy.
- Est: 1h

### P4-10 Admin dashboard
- Do: /admin with queue, failures, coverage by category and platform, tagging accuracy, cost and AI spend, budgets and takedown queue; users and roles.
- Test: Playwright as admin; RLS denies others.
- Accept: every section 2 metric shown where data exists.
- Est: 2h

### P4-11 Gold set tooling
- Do: labeling UI for a human gold set of 1,000 screens and an accuracy eval run on every tagging model change.
- Test: vitest accuracy metrics.
- Accept: eval script in the check loop once labels exist.
- Est: 1.5h

### P4-12 Scale run
- Do: run the Explorer over 100 apps (seed list plus discovered), monitor, fix failures.
- Test: `pnpm explorer:report` asserts 100 apps, about 5,000 screens, 300 flows, failure rate under 10%.
- Accept: report numbers met.
- Est: 2h agent time (crawl runs in background)

### P4-13 Phase 4 gate
- Do: gate check, review, fix top 3, tag `phase-4`.
- Test: `e2e/gates/phase4.spec.ts` plus explorer report.
- Accept: gate green.
- Est: 1h

---

## Phase 5. SEO

Done when: all hub types live and indexed; no Search Console errors.

### P5-01 Hub routes
- Do: /examples/[screen-type], /examples/[screen-type]/[category], /ui-elements/[element], /flows/type/[flow-type], /compare/[a]-vs-[b]; noindex with fewer than 6 items.
- Test: Playwright smoke on one of each.
- Accept: statically generated with revalidation.
- Est: 2h

### P5-02 Titles and descriptions
- Do: templates with real data ("42 pricing page examples from Stripe, Linear and more").
- Test: crawler asserts uniqueness across all public pages.
- Accept: zero duplicates.
- Est: 1h

### P5-03 Structured data
- Do: ImageObject, CreativeWork, BreadcrumbList, Article, Person, SoftwareApplication, FAQPage only where real.
- Test: JSON-LD schema validation per page type.
- Accept: zero validation errors.
- Est: 1.5h

### P5-04 Sitemaps
- Do: split XML sitemaps (screens, apps, hubs, lessons) with lastmod, image sitemaps, daily regeneration.
- Test: sitemap validator and coverage check.
- Accept: every indexable page present once.
- Est: 1h

### P5-05 Alt text and OG images
- Do: descriptive alt text from tags on every screenshot; generated OG images per page type.
- Test: crawler asserts no empty alt; OG image dimension check.
- Accept: all public pages covered.
- Est: 1.5h

### P5-06 Canonicals, noindex and robots
- Do: filtered and sorted views canonical to hubs; noindex rules; final robots.txt.
- Test: crawler rules test.
- Accept: no indexable duplicates.
- Est: 1h

### P5-07 Internal linking and breadcrumbs
- Do: every screen links to app, type hub, element hubs and related lessons; hubs cross-link; breadcrumbs everywhere.
- Test: link graph check (no orphans).
- Accept: every indexable page reachable within 3 clicks of home.
- Est: 1.5h

### P5-08 Curator intro slots
- Do: MDX intro per hub with 3 annotated best examples; hidden until a curator writes it, never auto-generated filler.
- Test: render test with and without intro.
- Accept: authoring guide in docs.
- Est: 1h

### P5-09 Revalidation on data change
- Do: workers call a signed revalidate endpoint with tags when items publish or change.
- Test: vitest signature check; e2e publish then page updates.
- Accept: updates visible within a minute.
- Est: 1h

### P5-10 Phase 5 gate
- Do: full local SEO audit (status, titles, JSON-LD, sitemaps, canonicals, alt). Search Console submission is human-only and listed. Review, fix top 3, tag `phase-5`.
- Test: `pnpm seo:audit`.
- Accept: zero errors.
- Est: 1h

---

## Phase 6. Creators

Done when: an invited designer publishes a system and sees pulls.

### P6-01 Creator schema
- Do: creator_applications, follows, notifications; profile fields and badges; creator_stats and item_stats views.
- Test: migrations and RLS tests.
- Accept: views match pulls table counts.
- Est: 1.5h

### P6-02 Profile page
- Do: /@[handle] with avatar, bio, links, specialties, followers, total pulls, published work, badges; Person structured data.
- Test: Playwright smoke; axe.
- Accept: works for seed creators.
- Est: 1.5h

### P6-03 Applications and invites
- Do: /creators directory, apply with portfolio, curator approval, invite links that skip review, founding badge for the first 100.
- Test: e2e apply then approve; vitest founding badge cutoff.
- Accept: invited creator lands in studio directly.
- Est: 2h

### P6-04 Studio for patterns
- Do: /studio upload screenshots or a URL, auto-extracted tokens and tags (editable), why points, prompt, save draft or submit for review.
- Test: e2e draft then submit then approve.
- Accept: drafts private by RLS.
- Est: 2h

### P6-05 Design systems
- Do: system editor (tokens, components, rules, master prompt), versions on publish, /systems and /s/[slug] with live component preview, light and dark toggle, token tables, credit, pull button, MCP id.
- Test: e2e publish a version; vitest token schema validation.
- Accept: pulls record the version.
- Est: 2h

### P6-06 Exports
- Do: /s/[slug]/export for CSS variables, W3C tokens JSON, Tailwind config, shadcn theme, React Native theme, Figma tokens, CLAUDE.md, .cursorrules, each with a credit line; exports log pulls.
- Test: vitest snapshot per format plus format validity (JSON parse, CSS parse).
- Accept: every format carries the credit line.
- Est: 2h

### P6-07 Fork and remix
- Do: fork into workspace, credit and link to original, forks listed on the original.
- Test: e2e fork; RLS on private forks.
- Accept: forked_from set and shown.
- Est: 1h

### P6-08 Creator analytics
- Do: pulls over time by source, saves, followers, top items, where taste is used.
- Test: vitest aggregation; Playwright view.
- Accept: numbers match pulls table.
- Est: 1.5h

### P6-09 Notifications
- Do: approved, featured, 100 and 1,000 pull milestones, new followers, comments; in-app and email (Resend or local outbox).
- Test: vitest triggers.
- Accept: one link and one unsubscribe per email.
- Est: 1.5h

### P6-10 Claiming
- Do: claim an Explorer-captured app or pattern with proof (DNS TXT or email on domain), curator review, credit moves to claimant.
- Test: e2e claim; vitest proof check with mock DNS.
- Accept: pulls credit the claimant after approval.
- Est: 1.5h

### P6-11 Phase 6 gate
- Do: gate e2e: invite, publish system, pull via copy and MCP, see pulls in analytics. Review, fix top 3, tag `phase-6`.
- Test: `e2e/gates/phase6.spec.ts`.
- Accept: gate green.
- Est: 1h

---

## Phase 7. Distribution

Done when: 1press works inside Claude, ChatGPT and Cursor.

### P7-01 OAuth 2.1
- Do: authorization server in the Rust service: metadata endpoints, dynamic client registration, authorization code with PKCE, token and refresh, scopes, revocation; login through the web app session.
- Test: cargo tests for PKCE and token lifecycle; e2e OAuth flow with the MCP client.
- Accept: matches the MCP authorization spec current at build time.
- Est: 2h

### P7-02 Workspace and get_my_system
- Do: /me/workspace active system, get_my_system tool.
- Test: e2e with an authed MCP client.
- Accept: returns the member's active system with credit.
- Est: 1h

### P7-03 Claude skill
- Do: skills/1press/SKILL.md with the taste standard, search and apply patterns, follow a design system.
- Test: skill lint (frontmatter, links).
- Accept: packaged zip.
- Est: 1h

### P7-04 Claude Code plugin
- Do: plugin with the skill, MCP config and commands /1press-search, /1press-press, /1press-check.
- Test: manifest validation.
- Accept: install instructions on /docs/mcp.
- Est: 1h

### P7-05 ChatGPT app
- Do: Apps SDK app on the same MCP with inline screen cards and Copy prompt.
- Test: widget render test.
- Accept: works in developer mode.
- Est: 2h

### P7-06 Editor and agent installs
- Do: one-click links for Cursor, VS Code, Windsurf, Zed; Gemini CLI extension; registry server.json.
- Test: link format tests; server.json schema validation.
- Accept: every link documented.
- Est: 1h

### P7-07 npm CLI
- Do: `npx 1press` search, pull a system into a repo as tokens.css and CLAUDE.md, run the checker.
- Test: vitest commands against a mocked API.
- Accept: works without login for public items.
- Est: 2h

### P7-08 Browser extension
- Do: MV3 extension: save any site to 1press, show its Taste DNA.
- Test: Playwright loads unpacked extension.
- Accept: minimal permissions.
- Est: 2h

### P7-09 Prompt variants for app builders
- Do: tuned Copy prompt variants for Lovable, v0, Bolt and Replit.
- Test: snapshot tests.
- Accept: each variant reviewed against the builder's current prompt guidance.
- Est: 1h

### P7-10 Phase 7 gate
- Do: e2e: OAuth MCP connect, search, get_pattern, get_my_system; CLI pull; extension save. Directory submissions are human-only. Review, fix top 3, tag `phase-7`.
- Test: `e2e/gates/phase7.spec.ts`.
- Accept: gate green.
- Est: 1h

---

## Phase 8. Tools and Learn

Done when: every tool exports tokens and a prompt.

### P8-01 Color palette tool
- Do: one brand color to light and dark ramps (OKLCH), neutrals, semantic colors, contrast grid.
- Test: vitest ramp math and contrast.
- Accept: exports tokens and a prompt.
- Est: 2h

### P8-02 Contrast checker
- Do: AA/AAA for any pair, nearest passing color.
- Test: vitest against WCAG reference values.
- Accept: exports tokens and a prompt.
- Est: 1h

### P8-03 Type scale
- Do: font pairing, modular scale, line heights, preview on real UI.
- Test: vitest scale math.
- Accept: exports tokens and a prompt.
- Est: 1.5h

### P8-04 Spacing and radius
- Do: 4 or 8px grid, radius, shadow and motion tokens.
- Test: vitest.
- Accept: exports tokens and a prompt.
- Est: 1h

### P8-05 Icon picker
- Do: Lucide, Phosphor, Heroicons at one size and stroke.
- Test: Playwright search and copy.
- Accept: exports a prompt with the chosen set.
- Est: 1.5h

### P8-06 Logo starter
- Do: wordmarks and simple marks from a name, monochrome first, SVG export.
- Test: vitest SVG validity.
- Accept: exports SVG and a prompt.
- Est: 1.5h

### P8-07 Screenshot to tokens
- Do: palette, type and spacing guessed from an image (Claude vision when keyed, else palette quantization).
- Test: vitest quantization on fixtures.
- Accept: exports tokens and a prompt.
- Est: 1.5h

### P8-08 Taste checker and roast mode
- Do: /check for pasted code, file or URL; rule checks plus AI review; marks linked to /learn; fix prompt with a chosen taste or the member's system; roast mode; pasted code not stored unless shared.
- Test: vitest on code parsing; e2e check and share.
- Accept: roasts are about designs, never people.
- Est: 2h

### P8-09 System exporter
- Do: combine tool outputs into one system in every export format.
- Test: vitest merge logic.
- Accept: reuses P6-06 exporters.
- Est: 1h

### P8-10 Tool saves
- Do: tool_saves table, save to workspace when signed in.
- Test: RLS and e2e save.
- Accept: every tool saves.
- Est: 1h

### P8-11 Lessons infrastructure
- Do: MDX lessons with tracks, do and don't pairs, real library screens, quizzes; /learn and /learn/[track]/[slug]; Article structured data.
- Test: render tests; quiz logic vitest.
- Accept: 3 to 5 minute reading time enforced by a word-count check.
- Est: 2h

### P8-12 First lessons
- Do: Foundations track complete (hierarchy, grids, typography, color, spacing) and at least 2 lessons in each other track.
- Test: content lint (length, quiz present, linked screens exist).
- Accept: every why-point slug used by patterns resolves to a lesson or glossary term.
- Est: 2h

### P8-13 Progress, badges and drills
- Do: lesson_progress, badges, one-minute daily drill with streak (drill pairs from library screens).
- Test: vitest streak logic; e2e drill.
- Accept: works signed out with local progress, synced on sign-in.
- Est: 2h

### P8-14 Glossary
- Do: /glossary/[term] and inline linking across the site.
- Test: link test.
- Accept: no term linked more than once per page.
- Est: 1h

### P8-15 Phase 8 gate
- Do: e2e over every tool asserting tokens and prompt export. Review, fix top 3, tag `phase-8`.
- Test: `e2e/gates/phase8.spec.ts`.
- Accept: gate green.
- Est: 1h

---

## Phase 9. Community

Done when: the first weekly breakdown is sent.

### P9-01 Votes and saves everywhere
- Do: optimistic vote and save on cards and detail pages.
- Test: e2e; RLS.
- Accept: rollback on failure.
- Est: 1h

### P9-02 Trending
- Do: trending_items view blending pulls, votes and saves with 7-day decay.
- Test: vitest decay function; SQL test.
- Accept: home and library sort use it.
- Est: 1h

### P9-03 Comments and reports
- Do: threaded comments with status, moderation in /curate, reports with reason.
- Test: e2e comment, report, moderate.
- Accept: rate limited.
- Est: 2h

### P9-04 Follows and feed
- Do: follow creators, feed of followed creators.
- Test: e2e.
- Accept: feed paginated.
- Est: 1h

### P9-05 Collections
- Do: public or private collections with ordered items, /collections/[id].
- Test: e2e; RLS.
- Accept: reorder by keyboard.
- Est: 1.5h

### P9-06 Weekly breakdowns
- Do: weekly_issues, /weekly and /weekly/[issue], React Email template, send via Resend or local outbox.
- Test: email render snapshot; e2e publish.
- Accept: one link and one unsubscribe.
- Est: 2h

### P9-07 Lifecycle emails
- Do: welcome with MCP install, first-pull follow-up, creator milestones, monthly benchmark.
- Test: trigger tests.
- Accept: unsubscribe honored.
- Est: 1.5h

### P9-08 Community policy
- Do: code of conduct, credit dispute process, public featuring log.
- Test: pages render.
- Accept: linked from footer and curate.
- Est: 1h

### P9-09 Analytics and privacy
- Do: PostHog events and funnel (visit, search or press, pattern view, pull, sign-up, week-2 return); GDPR export and delete-my-account.
- Test: event schema test; e2e export and delete.
- Accept: cookie-light by default.
- Est: 2h

### P9-10 Phase 9 gate
- Do: send the first weekly breakdown (Resend or outbox). Review, fix top 3, tag `phase-9`.
- Test: `e2e/gates/phase9.spec.ts`.
- Accept: gate green.
- Est: 1h

---

## Phase 10. Brand builder

Done when: a founder goes from brief to a working system in 15 minutes.

### P10-01 Brief and taste picks
- Do: brands table; brief form; choose 5 to 10 patterns or systems.
- Test: e2e; RLS.
- Accept: autosaved drafts.
- Est: 1.5h

### P10-02 Generation
- Do: palette, type pairing, logo and wordmark concepts (SVG, monochrome first), voice guidelines, full design system (strong Claude model when keyed, else deterministic generators from the tools).
- Test: vitest generator outputs validity.
- Accept: generation under 60 seconds.
- Est: 2h

### P10-03 Refine
- Do: sliders warm to cool, dense to airy, sharp to round; regenerate parts.
- Test: vitest slider transforms.
- Accept: changes preview live.
- Est: 1.5h

### P10-04 Ship
- Do: exports, brand sheet (PDF), logo files, MCP connection setting the brand as the active system.
- Test: e2e ship; PDF generated.
- Accept: get_my_system returns the brand.
- Est: 1.5h

### P10-05 Phase 10 gate
- Do: timed e2e from brief to working system under 15 minutes. Review, fix top 3, tag `phase-10`.
- Test: `e2e/gates/phase10.spec.ts`.
- Accept: gate green.
- Est: 1h

---

## Finish

### F-01 Full build time-lapse
- Do: ffmpeg stitches all frames into timemachine/full-build.mp4 with phase and task captions.
- Test: file exists and duration under 5 minutes.
- Accept: playable.
- Est: 1h

### F-02 Report
- Do: docs/REPORT.md: what was built, what is mocked and why, env vars, deploy steps, top 10 improvements, links to live preview, time machine and time-lapse.
- Test: checklist of required sections.
- Accept: written last, after every gate is green.
- Est: 1h
