# Decisions

Defaults chosen where CLAUDE.md is silent or the environment forces a choice. Newest at the bottom. Each entry: decision, why, how to revisit.

## Environment (2026-12-11)

State at planning time: every key in .env is empty; Docker, the Supabase CLI, flyctl, cloudflared and pnpm are not installed; Node 24, cargo and ffmpeg are present; no git remote.

**D-01 Everything external runs behind a flag with a local mock.** Each integration reads its env vars once in a `config` module per app and exposes `isLive('supabase' | 'anthropic' | 'redis' | 'r2' | 'resend' | 'posthog' | 'sentry' | 'vercel' | 'fly')`. Mocks keep the same interface and data shape so switching to live needs only keys. Listed in docs/SETUP.md.

**D-02 pnpm through npx.** No global pnpm and global installs are outside the project. Root package.json pins `packageManager: pnpm@9`; scripts and docs use `npx pnpm@9` until pnpm is on PATH.

**D-03 No push without a remote.** Commits are made locally after every working edit; pushing and Vercel previews start once GITHUB_TOKEN and a remote exist. Phase tags are local git tags.

**D-04 Local Postgres is PGlite, not Docker Supabase.** Docker is missing, so section 36 step 3 runs on PGlite (real Postgres compiled to WASM) with the pgvector extension, plus an `auth` shim schema (`auth.uid()`, `auth.role()`, `auth.jwt()` reading `request.jwt.claims`) identical in behaviour to Supabase. Migrations are plain SQL that run unchanged on Supabase. A pglite-socket server on port 54329 lets the Rust service (sqlx) and Node share one local database. Revisit: when Docker exists, add `supabase start` as a second CI target.

**D-05 Local storage instead of R2.** Without R2 keys, images go to `./storage` (gitignored) and are served by the web app at `/media/...` through the same URL builder. Switching to R2 changes only the storage driver.

**D-06 Postgres job queue instead of Upstash.** Without Redis keys, the queue uses the explorer_jobs table with `FOR UPDATE SKIP LOCKED`. Same interface as the Redis driver; idempotency, retries and dead-letter identical.

**D-07 Mock auth.** Without Supabase keys, a dev magic-link mock logs the link to the server console and sets an HMAC-signed session cookie with Supabase-shaped claims (sub, role, email). RLS sees the same claims through `request.jwt.claims`. Disabled in production builds unless `ONEPRESS_ALLOW_MOCK_AUTH=1`.

**D-08 Mock AI.** Without ANTHROPIC_API_KEY, tagging uses a heuristic tagger (DOM headings, text, structure); Press reprints use a deterministic template renderer with the chosen taste's tokens; reviews use rule-only scoring. Every AI call goes through one `ai` module that records model, tokens and cost_cents.

**D-09 Live preview without Vercel.** A local production build exposed through a Cloudflare quick tunnel; cloudflared is installed into `./.bin` if missing and network allows. If neither works, docs/LIVE.md says so and gives the local URL.

## Stack

**D-10 Claude models.** Cheap model for tagging: `claude-haiku-5-5`. Strong model for review, Press my app reprints and brand builder: `claude-opus-5-5`. Model ids live in one config file.

**D-11 Embeddings are local and shared.** Anthropic has no embeddings API, so text embeddings use all-MiniLM-L6-v2 (384 dims) and image embeddings use CLIP ViT-B/32 (512 dims). Node ingestion uses transformers.js; the Rust service embeds queries with fastembed using the same MiniLM model so vectors match. If the model cannot load, search falls back to full-text plus trigram.

**D-12 Hybrid ranking is reciprocal rank fusion.** Full-text (ts_rank_cd), trigram similarity and vector cosine lists are fused with RRF (k = 60), then multiplied by a small taste-score prior. Simple, tunable, and measured by the golden set.

**D-13 Next.js latest stable App Router, React Server Components, Server Actions for writes.** Data reads go through packages/db with RLS claims set per request.

**D-14 Fonts from @fontsource packages, self-hosted.** Fraunces (500), Bricolage Grotesque (variable, 400 and 600 used), JetBrains Mono (400), latin subset only, woff2, preloaded via next/font/local with size-adjusted fallbacks.

**D-15 Weights used.** Section 5 allows 2 weights: body 400 and 600 for emphasis; headlines Fraunces 500 count as the headline face, not a third body weight.

**D-16 Type scale tokens.** --text-1 14px, --text-2 16px, --text-3 20px, --text-4 28px, --text-5 40px, --text-6 56px. Most pages use 4 of them, per section 5.

**D-17 Theme.** Follows prefers-color-scheme; a toggle stores an override in a cookie so server rendering matches and there is no flash.

**D-18 API key format.** `op_live_<8-char prefix>_<32-char secret>`; stored as SHA-256(secret + server pepper) with the prefix indexed for lookup. Shown once.

**D-19 Rate limits.** Anonymous MCP/API: 60 requests per minute per IP, 1,000 per day. Keyed: 600 per minute. Press: 3 per day anonymous, 10 per day members (section 39). Submit and comment: 10 per hour per member.

**D-20 Pull logging.** The web app writes copy pulls directly; the Rust service buffers MCP and API pulls in memory and flushes every 3 seconds or 500 rows. Anonymous pulls store a daily-rotating hashed visitor id, never raw IPs.

**D-21 Screenshot format.** Originals stored as WebP quality 85; thumbnails at 320, 640 and 1280px wide, fixed aspect ratio from capture, blurred 16px placeholder as a data URL in the row.

## Content and policy

**D-22 Seed captures use public pages only.** Phase 1 captures public marketing, pricing, product, docs and sign-in/sign-up entry pages of the seed apps; no logins, no test accounts until the team owns them. robots.txt honoured; one request per 2 seconds per host. If the build machine has no outbound network, a small committed fixture set keeps tests and pages working and the gap is logged.

**D-23 Seed patterns and why points are written by the build agent acting as curator,** labeled "curated by 1press" and reviewable in /curate. Human curators (Dennis plus 2) review them before launch.

**D-24 Benchmark votes are never simulated.** Before launch the leaderboard shows a clearly labeled curator pilot; public numbers come only from real blind votes.

**D-25 Hub intros are human-written.** Hubs render without an intro block until a curator writes one; no generated filler (section 25).

**D-26 Support contact.** /about uses `hello@1press.com` as the support address placeholder until the founder sets a real one (listed in SETUP.md).

## Build session 1 (2026-12-11)

**D-27 Local Postgres 18 replaces PGlite (supersedes D-04).** Homebrew Postgres 18 is on the machine. pgvector 0.8.1 is built from source into `./.bin/pgext` and loaded through Postgres 18's `extension_control_path` and `dynamic_library_path`, so nothing is written outside the project. `scripts/pg.sh start` runs a cluster in `.cache/pg` on port 54322 (the Supabase local default). The same `auth` shim (packages/db/local/supabase_shim.sql) gives `anon`, `authenticated`, `service_role` roles and `auth.uid()`, `auth.role()`, `auth.jwt()`. RLS tests use `SET LOCAL ROLE` plus `request.jwt.claims`, exactly like PostgREST.

**D-28 Each DB test file gets its own fresh database** (`onepress_test_<pid>_<rand>`), migrated and dropped afterwards, so tests never touch dev data.

**D-29 pnpm installed into `./.bin/pnpm`** (supersedes D-02's `npx pnpm@9`), npm and pnpm caches in `./.cache`. Scripts prepend `./.bin/pnpm/bin` to PATH.

**D-30 Aggregate views (item_stats, creator_stats) run with owner rights** so pull counts are public while raw pull rows stay private to admins and the credited creator.

**D-31 Theme override in localStorage with a tiny inline script (refines D-17).** Reading a cookie in the root layout would make every page dynamic and break the static-first budget in section 31. An inline script sets `data-theme` before paint from localStorage, so there is no flash and pages stay static. A cookie is still written for future server use.

**D-32 Local servers need port binding outside the sandbox.** The Claude Code sandbox blocks `listen` and local TCP connects, so the dev server, Postgres and e2e runs are started with the sandbox off. Settings option: `sandbox.network.allowLocalBinding: true`.

**D-33 Status tags carry color in a dot, not the text.** Success, warning and danger text on light surfaces fails 4.5:1, so those tags use ink text and an 8px status dot (found by axe on /dev/ui).
## Engine lane (2026-12-11)

**D-engine-01 Lane dev data in `onepress_engine`.** The engine lane shares main's Postgres cluster (port 54322) but seeds into its own database so crawls never collide with main's dev data. The seed is rerunnable against any database through DATABASE_URL, so main runs it after merging.

**D-engine-02 One screen row per rendered variant.** Each captured page yields rows at 390, 768 and 1440px; dark rows are stored only when the page honours prefers-color-scheme (dark render differs from light). Variants of one page share page_url and app_version_id, so the library can group them.

**D-engine-03 Interim score stage.** Until `@1press/taste` exports `scoreSample` (P1-12, main), `apps/workers/src/score` computes the rule subset that needs no judgement (type sizes, weights, accents on actions, contrast, touch targets, emoji icons, hype words). It switches automatically when the export exists. Screens under 70 are never featured.

**D-engine-04 Seed pattern prompts use a local stub** (`apps/workers/src/seed/prompt-stub.ts`) with the planned API of P1-13; every prompt and variant carries a credit line linking to /p/<slug>.

**D-engine-05 Queue backoff and priority.** A failed attempt n waits min(30s x 4^(n-1), 1h) with 20% jitter; after max_attempts (3) or a NonRetryableError the job is `dead` (status `failed` is unused). Higher `priority` runs first among ready jobs and never makes a job ready earlier. Claims hold a lease (`locked_at`, `locked_by`); `recoverStuck` requeues jobs running longer than 15 minutes.

**D-engine-06 Discover sources.** Product Hunt (Atom feed, site resolved through its redirect link), Show HN (Algolia API, points over 40), YC launches (public JSON), Awwwards sites of the day (site from the detail page's Visit Site link), SiteInspire, App Store top free (Apple marketing RSS), Google Play top charts (store page ids), pending submissions. Priority = 0.55 popularity + 0.3 category gap (thin library categories first) + 0.15 multi-source bonus. Candidates live in `explorer_candidates` (admin-only RLS). App store candidates wait for mobile capture (P4-08). Zero-result queries are surfaced as backlog themes for curators, not URLs.

**D-engine-07 Mobile capture is opt-in per machine.** Workers capture mobile only when `ONEPRESS_MOBILE_CAPTURE=1` and a booted iOS Simulator (driven through `idb`, since simctl has no accessibility tree) or `adb` is present; elsewhere the stage logs the reason and skips. The walker taps only forward buttons (Continue, Next, Not now, Skip last) and tabs, never sign in, sign up, pay, subscribe, post or delete. Without a vision key, mobile tokens are a pixel estimate (background, text, accent from a quantized histogram); type and spacing wait for the vision model.

**D-engine-08 Analyze defaults.** Colors within RGB distance 12 merge; accent is the most-used chroma >= 0.2 color on interactive elements; spacing base is 8 when 75% of values sit on the 8px grid, else 4 at 70%, else none. Heuristic tag confidence is min(0.9, 0.3 + 0.75 x type score); under 0.6 goes to curators. The Claude tagger (claude-haiku-5-5, effort low) uses structured outputs constrained to the vocab and falls back to the heuristic on any error or refusal (Haiku has no server-side fallback). Embeddings run fp32 locally (MiniLM 384, CLIP 512) cached in `.cache/models`; `ONEPRESS_SKIP_MODELS=1` skips model tests offline. Prices in analyze/cost.ts checked against the Claude API reference on 2026-12-11.

**D-engine-09 URL guard.** Ports: default, 80, 443, 8080, 8443 only. Every resolved address must be public unicast (ipaddr.js), including IPv4 embedded in IPv6 (mapped, 6to4, Teredo, NAT64); single-label hosts, localhost, *.local, *.internal and metadata hostnames are refused before DNS. safeFetch and the capture browser connect only to the addresses the guard approved (pinned lookup and a local guard proxy for all Chromium traffic, since route handlers miss redirect hops and Chromium resolves DNS itself). Redirects at most 5, checked per hop. Defaults 5 MB, 15 s.

**D-engine-10 robots.txt.** Token `1pressExplorer`, falling back to `*`; longest match wins, Allow wins ties; cached 24h per origin. 4xx = allow all; 5xx or network error = disallow all, retried after 1h. Crawl-delay feeds the per-host limiter.

**D-engine-11 Capture.** One page load per theme in a fresh context (no cookies, service workers or downloads; reduced motion); widths 390/768/1440 by resizing the window (heights 844/1024/900); full pages cut at 8,000px; cookie banners hidden with CSS, nothing clicked. Dark mode = light and dark first screens differ by more than 10/255 mean (64x64 greyscale). Keys `screens/<slug>/<sha256(finalUrl|UTC day)[:16]>/<vp>-<theme>-<full|view>.webp`, so recrawls on later days keep old images for app history. Thumbnails 320/640/1280 WebP q85, never upscaled. Sampler caps: 1,500 elements, 400 outline nodes, 300 links.

**D-engine-12 Theme by appearance.** A page that ignores prefers-color-scheme yields one screen row per viewport, labeled light or dark by its own background (luminance under 0.18 = dark), so dark-only apps like Linear file under dark. Pages that honour dark mode keep one row per theme.

## Lane mcp

**D-mcp-01 Sentry deferred in the Rust service.** No SENTRY_DSN exists yet; errors go to JSON logs (5xx logged with code). When a DSN arrives, add the `sentry` crate with the tower layer; main.rs already warns if the DSN is set.

**D-mcp-02 Rust tests own their database.** Each test binary creates `onepress_mcp_t_<pid>_<rand>` on the local cluster, applies the shim and every migration, then `services/mcp/tests/fixtures/seed.sql` (generated by `scripts/gen_seed.py`, 16 apps, 63 screens, 12 patterns, 4 systems). Stale test databases from dead processes are dropped on the next run.

**D-mcp-03 Service port.** The service listens on PORT (default 3002 locally, the lane port; 8080 in the Docker image). Fly runs one machine in iad with scale to zero; the second region (ams) is one `flyctl scale count` away and documented in SETUP.md.

**D-mcp-04 Hybrid search ranking.** Four ranked lists fused with reciprocal rank fusion (k = 60): Postgres full-text with an OR tsquery and a prefix on the last word (weight 1), trigram word similarity on title and summary (0.5), facet boosts from query understanding (1.5), and MiniLM text-embedding cosine (1, only with the `fastembed` cargo feature; the default build is FTS-only per the plan's fallback). A taste prior of at most 0.005 breaks near-ties. Query understanding maps plain words to screen types, elements, styles, categories, platforms, theme and app names through alias tables in `search/query.rs`; these boost and never filter, so loose phrasing still returns results. Explicit filters are hard filters. Results cached in moka for CACHE_TTL_SECS (60).

**D-mcp-05 Color filter.** `color=#rrggbb` matches screens with any palette color within RGB distance 60 (`public.colors_near`, migration `20261211103000_mcp_search.sql`).

**D-mcp-06 Golden set judged by attributes.** `services/mcp/golden/queries.json` holds 200 queries; each judgment is a set of attribute constraints (screen_type, theme, platform, app, category, ui_elements, styles) rather than a list of ids, so it stays valid as the Explorer adds apps. P@10 is normalized by min(10, relevant items in the library). On the fixture library: P@10 0.988, zero-result rate 0. The set was written alongside the alias tables, so it is optimistic; replace a share of it each month with real queries from `search_queries` (logged with result_count, zero-result rows feed the Explorer backlog).

## Lane: tools

**D-tools-01 Lessons are Markdown with three custom fenced blocks, not MDX.** Files in packages/tools/content/lessons/<track>/<slug>.md with frontmatter, plus ```do, ```dont and ```quiz blocks, parsed by our own small parser into a typed AST and rendered by our components. No HTML passthrough. Why: no next.config change (shared file), content is lintable (reading time 3 to 5 minutes, quiz present, glossary terms exist) and safe. Revisit if creators need components inside lessons.

**D-tools-02 Tool logic lives in a lane-owned package, @1press/tools.** Pure TypeScript with vitest; the web routes stay thin. Until main adds the dependency to apps/web (requests.md), routes import it through one relative-path stub file.

**D-tools-03 Lane exporters until P6-06 lands.** The system exporter needs CSS variables, W3C tokens, Tailwind config, shadcn theme, React Native, Figma tokens, CLAUDE.md and .cursorrules now. The tools lane ships its own format-id based `exportSystem()` in packages/tools/src/exporters.ts; when the community lane's P6-06 exporters land, one of the two is folded into the other at merge time. Every export carries a credit line back to 1press.

**D-tools-04 Icon sets are prebuilt JSON catalogues.** Lucide (ISC), Phosphor regular (MIT) and Heroicons outline (MIT) are converted at build time into packages/tools/data/icons-<set>.json and fetched only by the icon picker page, so no other page ships icon data.

**D-tools-05 The pasted-code checker reads source, not a render.** /check scores pasted CSS, HTML, JSX/TSX (Tailwind classes included) from the text itself; URL checks reuse the main lane's page rules (P1-12) through the worker capture once available, and fall back to fetching the HTML and scoring it as code. Pasted code is only held in memory for the request and stored only when the user shares the result.


**D-tools-06 Screenshot to tokens stays in the browser.** Quantization runs on a canvas and the page promises the image never leaves the browser. Claude vision (type and spacing guesses) is a follow-up behind ANTHROPIC_API_KEY with an explicit "analyze with AI" opt-in, logged in docs/lanes/tools.md.

**D-tools-07 /tools/taste-dna is a doorway, not a second DNA engine.** It normalizes a domain and opens /dna/<domain>, which the press lane owns.

**D-tools-08 Shared checks store a hash, never the code.** Share re-scores on the server (so scores cannot be forged), stores score, marks, roast and the SHA-256 of the input in public.checks with public=true, and /check/[id] is noindex. Existing RLS allows anonymous inserts. A per-process rate limit (20 URL checks, 30 shares per 10 minutes per hashed IP) stands in until main ships the shared limiter.

**D-tools-09 Learn progress syncs through tool_saves.** Signed-out progress lives in localStorage; when signed in it merges into one tool_saves row (tool = 'learn-progress'), because lesson_progress references a lessons table that stays empty while lessons are Markdown files. Drills use 12 built-in pairs drawn as data until curated library pairs exist.

**D-tools-10 Unknown /check/[id] is a soft 404.** The shared root loading.tsx streams responses, so notFound() renders the not-found UI with status 200; the page is noindex. Tests assert the not-found UI, not the status.
**D-engine-13 Element crops.** Cut from the 1440 light render only, by DOM box from the capture outline: semantic tags and ARIA roles (navbar, footer, form, table, sidebar, modal, tabs, search-field), one per type per screen, plus up to 4 plan cards (2 to 5 same-width siblings, each 160px or larger, each containing a price). Boxes padded 8px, under 48x24 image px dropped, over 60% overlap with an earlier crop skipped. Stored as WebP q85 beside the screen's images with a CLIP image embedding (null when models are off). Crop failures are logged and never fail the screen.

**D-engine-14 Pattern callouts and curated seed data.** Callout `x` and `y` are fractions (0 to 1) of the full screenshot's width and height, so they survive thumbnails and responsive images. Seed patterns live in apps/workers/src/seed/patterns.json, written by curators from the captured screens; `pnpm seed:patterns` derives tokens from the app version's captured design system, builds the prompt and five tool variants with the local prompt stub until P1-13 lands, and upserts by slug as published (featured ones get featured_at). The curator's screen type also corrects the screen row. A pattern averages 3.5 or more on the rubric; featured ones 4 or more with exactly 3 callouts.

**D-engine-15 Near-duplicate pages.** After capture, a page is skipped as a near-duplicate of an earlier one when the 64-bit difference hashes of the desktop light first screens are within 4 bits and the page texts share at least 90% of their words. Both are needed: sign-in and sign-up pages often look alike but read differently.

**D-engine-16 Interaction videos.** Up to 3 pages per app (pricing, home, features first) get one recorded load at 1280x800 with motion allowed. In-page scan finds toggles (switches, pressed buttons, Monthly/Yearly), tabs, header menus, dialog triggers and accordions (details/summary, expanded=false). Never touched: links that leave the page, submit buttons, anything in a form that is not type=button, and buttons whose text says buy, pay, sign, log in, subscribe, delete, download, start, contact and similar (summary elements are exempt, they only open their details). After load, main-frame navigations are aborted. One target per kind, 3 at most; each is hovered, clicked, held 1.6s, then restored (click again or Escape). Clips are cut with ffmpeg to MP4 (H.264 CRF 30, faststart) and WebM (VP9), 24 fps, no audio, under 8s and 2 MB (retried at 960px, else dropped), with a WebP poster. Rows go in `screen_videos`. Without ffmpeg the stage logs the reason and skips.
**D-mcp-07 MCP sessions for older protocol clients.** The MCP runs rmcp's streamable HTTP with `legacy_session_mode` on and JSON responses. Clients speaking 2025 protocol versions (Claude Code, Cursor, the TypeScript SDK today) only send clientInfo at initialize, so a stateless server cannot attribute their pulls to a client; in-memory sessions (5 minute idle expiry) keep it. Clients on 2026-07-28 send clientInfo per request and are served statelessly anyway. A session lost to a machine restart gets 404 and the client re-initializes, per spec.

**D-mcp-08 API keys and rate limits.** Keys are `1p_<8 char prefix>_<secret>`; the service looks up by prefix and compares `sha256(pepper:secret)` in constant time. Invalid credentials are a 401, never a silent downgrade to anonymous. Limits are in-memory GCRA (governor) per Fly machine: 30 a minute per anonymous visitor (daily-rotating IP hash), 600 per key or account; MCP tool calls and /v1 share the buckets. With two machines the effective anonymous limit can double; a shared Redis limiter is listed in IMPROVEMENTS if abuse shows up.

**D-34 Canonical taxonomy lives in packages/db/src/taxonomy.ts.** Screen types, UI elements and flow types are grouped under parent rows with `group-` slugs (so a group never collides with a tag); styles and categories are flat. `pnpm --filter @1press/db seed` upserts it; `db:dev` seeds too. The engine vocabulary stays where the taggers use it, and a workers test fails if it drifts outside the taxonomy.

**D-35 RLS meta-test allow-list.** Any table with a status, visibility or public column must gate anon reads on that column or on ownership or staff helpers. `benchmark_months` is the only allow-listed exception: it holds public month metadata, while its runs and votes stay gated.
**D-mcp-09 press and check_taste reuse the lanes' engines.** `press` inserts a queued row in `public.presses`, the same way the web does, and the press worker claims it; the cache key (`normalizePressUrl` + `pressInputHash`), taste ids (`linear`, `stripe`, `things`, `arc`, `surprise`, `system:<slug>`), the week-long cache and the 3 and 10 daily limits match the press lane, with Node-computed test vectors in `press.rs`. MCP presses are counted by account or by the service's own visitor hash, so they are a separate daily allowance from web presses for anonymous users. `press` is the one write tool: the first call only describes what will happen and asks the model to get the user's agreement; it runs on `confirm: true`. It waits up to PRESS_WAIT_SECS (45) and otherwise returns a link plus `get_press`. `check_taste` posts to the web app's internal `/api/mcp/check` (INTERNAL_API_URL, INTERNAL_API_TOKEN), which runs the tools lane's `checkCode`, `fixPrompt` and `roast`; without INTERNAL_API_URL a small built-in rule set answers and the result says `engine: basic`. Pasted code is never stored.

**D-mcp-10 Client IP from one trusted header.** Rate limits and press allowances key on the client IP, so only the header our proxy sets is trusted: TRUSTED_IP_HEADER, defaulting to `fly-client-ip` when FLY_APP_NAME is set; otherwise the socket address. X-Forwarded-For from callers is ignored, since it can be forged.

**D-engine-17 Score stage routes.** Every screen gets the shared taste score (`scoreSample`) and its marks. The desktop light render of each page also gets a 7-criterion rubric: from the review model (claude-opus-5-5, structured output, effort medium) only when a key exists, a screenshot is present and the taste score is 75 or more; otherwise an estimate from rule sub-scores in which originality never exceeds 3. Routes: under 60 = `reference` (searchable, never featured); 75+ with rubric average 4+ = `candidate` (curator queue); everything else `library`. Only desktop light renders can be candidates. Stored on `screens` (taste_marks, rubric, rubric_avg, rubric_model, rubric_note, score_route). The interim scorer and the seed prompt stub were removed now that P1-12 and P1-13 are on main.

**D-engine-18 Recrawl and Redesign watch.** A daily `recrawl-schedule` job enqueues `recrawl` jobs (idempotent per app per day) for apps past their cadence: weekly for the top 25 apps by screen pulls over 30 days (the seed list until pulls exist), monthly for the rest. A recrawl creates a new app version and updates the app's current screens in place (matched by page, viewport and theme, or by page and viewport for pages without dark mode, whose appearance label can flip), so ids, patterns, crops and videos stay attached. The home page's first screen (top 900 px at 1440) is diffed against the previous capture; `judgeRedesign` needs a 30% visual change plus a design system change (or a large system change alone). On a redesign: the previous rows are re-inserted as history rows (`superseded_at` set, previous version), patterns move to those history rows because their why points describe the old design, and a `redesign_posts` draft (before and after images, summary, system diff) waits for curators. Library and search must show only `superseded_at is null` rows. The worker now registers explore, recrawl and recrawl-schedule handlers.

**D-engine-19 Worker scaling.** Workers deploy as one Fly app with two process groups: `worker` (shared-cpu-2x, 4 GB, 2 jobs each) and `scaler` (one always-on shared-cpu-1x). Fly autoscaling follows HTTP load, which queue workers lack, so the scaler sets running worker machines to ceil((ready + running) / 2) within SCALE_MIN..SCALE_MAX through the Machines API (start and stop a pre-created pool; it reports `missing` when the pool is too small). Stop is SIGINT with a 300 s kill timeout so jobs drain. Dead jobs are requeued with `pnpm queue:replay`. Deploy steps live in apps/workers/README.md.
**D-mcp-11 OAuth 2.1 in the Rust service, consent on the web.** The service is the authorization server (RFC 8414 metadata, RFC 9728 protected resource metadata, RFC 7591 dynamic registration, code flow with PKCE S256 only, refresh rotation, RFC 7009 revocation, `iss` on the redirect). Sign-in and consent live on the web at `/oauth/consent`: the service hands over an HMAC-signed request (15 minutes), the web signs an approval naming the member (2 minutes) and the browser returns to `/oauth/approve`, which issues a 10 minute single-use code. Codes, access tokens (1 hour) and refresh tokens (30 days) are stored as peppered hashes. Scope is `read` only, since every account tool reads. Two MCP endpoints: `/mcp` serves everyone and accepts an optional token (an invalid one gets a 401 with `WWW-Authenticate` so clients refresh), and `/account/mcp` requires one, which is what makes clients like Claude start OAuth; directory listings use `/account/mcp`. Client ID metadata documents (URL client ids) are not supported yet; logged in IMPROVEMENTS.

**D-mcp-12 ChatGPT app on the MCP Apps standard.** ChatGPT now reads the open MCP Apps extension (spec 2026-01-26), so the "ChatGPT app" is one widget resource on the same server: `ui://1press/cards-v1.html`, `text/html;profile=mcp-app`, linked from search_screens, search_patterns and get_pattern with `_meta.ui.resourceUri` plus the `openai/outputTemplate` alias and status strings. The widget is self-contained vanilla HTML and JS (no external scripts): a strip of screen cards or a pattern detail with swatches, Copy prompt (calls get_pattern through the host when needed, clipboard with a fallback) and a link back, credit on every card. It speaks the MCP Apps postMessage bridge and uses `window.openai` when present. CSP allows images from the site origin only. Clipboard inside the ChatGPT iframe is not documented; the widget declares `clipboardWrite` and falls back to a clear message. Bump the URI on breaking HTML changes (hosts cache by URI).

**D-36 Library cards are pages, not variants.** The Explorer stores six screens per captured page (390, 768, 1440 in light and dark). The library shows one card per page and theme (view `library_pages`: widest viewport), light by default with a Light/Dark toggle; the screen page switches variants. Cards load the engine's 640px viewport crop (`-view-640.webp`, about 9 KB) instead of the full capture (about 150 KB); the full capture loads only on hover for the scroll preview, through a `display:none` lazy image.

**D-37 Cards use `content-visibility: auto` instead of a JS virtualizer.** With 36 cards per page and fixed 4:3 frames, the browser skips offscreen rendering without client JavaScript, keeping the library under the 100 KB JS budget. Paging is plain links (shareable, crawlable); revisit infinite scroll if pages grow.

**D-38 Quick search fallback.** `/api/search` asks the Rust service (`SEARCH_API_URL`) with a 350 ms timeout and falls back to Postgres full-text (OR-of-lexemes tsquery plus trigram title similarity). Every query is logged to `search_queries` with its result count for the Explorer backlog.

**D-39 No root loading.tsx.** A root `loading.tsx` makes every route stream before `notFound()` can run, so unknown slugs answered HTTP 200 (soft 404s that crawlers index). Routes now return real 404s; Next keeps the current page on screen during navigation, and library pages render in well under a second. A route that needs a skeleton adds its own `loading.tsx` below a segment that has already validated its params.
**D-engine-20 Capture fidelity fixes.** Before shots the page is scrolled in steps of 0.75 viewport every 180 ms (8 s cap) so lazy images and scroll-triggered reveals load, then images get up to 3 s to finish. Consent overlays the selector list misses are hidden by text: fixed or sticky boxes mentioning cookies, consent, GDPR or privacy choices with 1 to 8 buttons (never the nav header); nothing is clicked. Pages without dark mode are labeled light or dark by the mean luminance of the whole page (under 0.45 = dark), not the first screen's background.

**D-engine-21 Scale run.** `pnpm explorer:run` queues one `explore` job per app (seed list, then a hand-picked wave 2 of 68 well-known product sites across thin categories, then discovered candidates by priority, skipping free-hosting subdomains) and runs them in-process at concurrency 4 with 14 pages and 2 video pages per app; the list is padded 15% for failures. Flows per app rise to 4. `pnpm explorer:report` checks 100 apps, about 5,000 screens (asserted at 4,500), 300 flows and a capture failure rate under 10%, where failure = failed pages / (captured + failed) over each app's latest explore job; robots, off-site redirects, duplicates and 4xx are policy skips, and a dead job counts as a failure.
**D-mcp-13 npm CLI.** Package `1press` (bin `1press`, run as `npx 1press`), zero runtime dependencies, Node 20+, MIT licence for the client code (library content stays credited to its makers under the site terms). It talks only to the /v1 REST API with User-Agent `1press-cli/<version>` so pulls attribute to client `cli`; keys from ONEPRESS_API_KEY or --key; `pull` writes the export file and a CLAUDE.md section between `<!-- 1press:start -->` and `<!-- 1press:end -->`, idempotently, never dropping credit lines.


**D-40 Our own session cookie over Supabase Auth.** Supabase only proves identity (magic link token hash, or OAuth with PKCE, called over its REST API without the SDK); the web then sets its own HMAC-signed `op_session` cookie (30 days). One helper, `getSessionUser()` in apps/web/lib/auth, serves every lane; their stubs delegate to it. Without Supabase keys, a dev magic link mock signs a 15-minute token, logs the link and shows it on /signin; it is off in production unless `ONEPRESS_ALLOW_MOCK_AUTH=1`, and always off once Supabase is configured. Older lane dev cookies (`op_lane_session`, `op_dev_uid`) are honored outside production only, so lane e2e helpers keep working.

**D-41 Signed-in header without dynamic pages.** The header stays static (D-31): a non-secret `op_signed_in=1` cookie, set beside the session, lets a tiny client component swap "Sign in" for "Account". It carries no identity; every account page checks the real session on the server.

**D-42 API keys are made by the web, verified by the Rust service.** /me/keys creates `1p_<prefix>_<secret>` keys hashed as sha256(`API_KEY_PEPPER:secret`), byte-for-byte the Rust `hash_secret` (a shared test vector guards it). The full key is shown once; members keep up to 10 active keys; revoking is immediate.
**D-engine-22 Admin dashboard access.** /admin is admin-only and /admin/gold is open to curators and admins; signed-out visitors go to sign-in, other signed-in people get a plain 404. Every read runs under the viewer's claims so RLS applies. Press spend comes from `admin_press_spend()`, a security definer function that checks `is_admin()`, because `presses.cost_cents` is not granted to members. Activation and aha rate show "Needs PostHog" until product analytics exist; everything else reads the database.

**D-43 Submissions publish what they bring, the Explorer captures the rest.** `review_submission()` (curators only, security definer) finds or creates the app by host, publishes uploaded screenshots as `source = 'submission'` screens (tag confidence 0.9 with a curator-chosen type, else 0.3 so they land in the low-confidence queue), and puts the site at priority 100 in `explorer_candidates`. Reject and request changes need a reason; approvals and rejections go to the public featuring log. /curate owns submissions, Explorer drafts, low-confidence tags and pattern featuring (rubric average 4+ and 3 callouts, enforced in SQL); creator drafts, systems and claims stay in the community lane's /studio/review.
**D-engine-23 Flows at scale.** Flow templates use only taxonomy flow types (the earlier `upgrade` and `documentation` were not in the taxonomy; they are now `subscription-upgrade` and a `product-tour` named "Find the docs"). New templates cover page types the crawler finds often: enterprise and security review, integrations, help and contact, about and careers, features to plans. The site root (and locale roots like /en-gb) always counts as home for flows, whatever the tagger called it. Two-step fallbacks (home to sign up, sign in or download) apply only when the app has no flow of that type. Up to 5 flows per app. Page samples now keep their links, and `pnpm flows:redetect` rebuilds every app's flows from current captures without recapturing (older captures fetch their HTML once, robots respected), removing the app's stale flows. Wave 3 adds 92 well-known products in thin categories; `explorer:run --skip-captured` crawls only apps without current screens.

**D-engine-24 Skip reasons and robots fetch.** Explore job results count policy skips by reason (robots, off-site redirect, near-duplicate, HTTP status) and /admin shows the totals, so whole-app skips are visible. safeFetch accepts response headers up to 128 KB: sites like Webflow send CSP headers past Node's 16 KB default, the robots.txt fetch failed, and a network error means disallow all (D-engine-10). Instagram and Threads stay uncaptured: their robots.txt disallows every agent we could use and Meta's notice forbids automated collection; they can enter through a claim or a manual submission. Height is removed: the product shut down.

**D-engine-25 Real links before guessed paths.** The page planner now lets the home page's navigation and footer links claim page-type slots before the generic seed paths (/pricing, /features, /about...). Before, a guessed path that 404s took the type's only slot, so sites like Anthropic, Allbirds, Calm and Medium were captured as a home page and 13 skips. Seed paths still fill any type the links did not provide, but when the home page gave any links, unverified seed paths rank after every real link, so 13 guessed 404s cannot fill a 14-page cap. With no links at all (a script-only home page), seed paths are all there is and keep their place.
**D-engine-25 Real links before guessed paths.** The page planner now lets the home page's navigation and footer links claim page-type slots before the generic seed paths (/pricing, /features, /about...). Before, a guessed path that 404s took the type's only slot, so sites like Anthropic, Allbirds, Calm and Medium were captured as a home page and 13 skips. Seed paths still fill any type the links did not provide.

**D-44 Time machine reads the repo folder at request time.** /timemachine parses timemachine/frames/index.txt, notes.json and the step folders on each request and serves images through a route that only accepts frame PNGs and step WebPs. 1x, 10x and 60x play 1, 10 and 60 frames a second (frames are 15 seconds apart, so 1x is already 15 times real time). Open in development and on staging (`ONEPRESS_STAGING=1`); curators and admins only in production; always noindex and disallowed in robots.txt. Commit links appear when `GITHUB_REPO_URL` is set. Once frames move to R2 (over 500 MB), the loader switches to the R2 index.

**D-45 Performance budgets as measured.** `pnpm lighthouse` (scripts/lighthouse.mjs) runs against a production build on port 3100 with a 4G profile (9 Mbps, 85 ms RTT, 4x CPU slowdown); Lighthouse's default mobile profile is Slow 4G, which section 31 does not name. LCP, CLS, TBT (lab stand-in for INP) and score use section 31's numbers. The 100 KB JavaScript budget applies to app code on top of the framework: React DOM plus the Next.js runtime are about 125 KB gzip on every App Router page and cannot be cut from the app, so the literal "under 100 KB total" is not reachable on this stack. Total first-load JS is capped at 150 KB gzip (today 142 to 144 KB) so any regression fails. To get there: Radix left the first load (no barrel side effects in @1press/ui, dependency-free Toast and Tabs, command palette and mobile sheet load on first use), CSS is inlined (three render-blocking requests gone), and the home page's LCP image loads eagerly with high priority.

**D-46 Phase 1 gate review (P1-37).** Fixed: pattern pages overflowed horizontally at every width (Tabs grid sized to its longest code line); /press crashed on community design systems whose type scale is named steps (systemToTaste now sanitizes type tokens); home section subtitle overlapped its heading and the Trending heading sat off the page column. Also: sitemap lists patterns only when their screen and app are published, and the curate e2e cleans up the apps it creates. The rest is in IMPROVEMENTS.md.

**D-47 Preferred theme per page.** `library_pages.preferred` is true for a page's light capture, or its dark capture when no light one exists. Default library views, hubs, home and sitemaps filter on it instead of `theme = 'light'`, so dark-only sites (Raycast) are no longer invisible everywhere. The library's theme control gains "Auto" (the default) next to Light and Dark.

**D-48 Internal linking (P5-07).** Screen-type and UI-element tags on screen and pattern pages link to their hubs; pattern breadcrumbs go Library > type hub > pattern; home lists the biggest hubs under "Popular examples". An e2e link-graph test crawls three clicks from home and fails on any sitemap URL it cannot reach.

**D-49 Phase 5 gate review (P5-10).** `pnpm seo:audit` runs the SEO suites (sitemaps and titles, JSON-LD, alt and OG, link graph, hubs, revalidation) against the production build: 24 of 24. Fixed in review: the tagger's catch-all "other" type no longer gets an indexable hub (404, out of sitemaps and related lists); OG cards carry `CDN-Cache-Control` so the edge renders each at most daily; `seo:audit` itself now runs from the root. Human-only: submit /sitemap.xml in Google Search Console and Bing Webmaster Tools, and write the first curator hub intros (docs/HUB_INTROS.md). The dev e2e config runs 4 workers locally, since this machine also serves the lane dev servers.

**D-50 Home fold test follows the 43a hero.** The owner-approved home leads with "Browse for free" and a "Press my app" pill; the inline press field moved below the agents band. The 390px fold test now checks both hero actions (about y=416) instead of the field. The hero install transcript's check mark uses `--success` (4.5:1 on the lavender box) instead of a hardcoded GitHub green that axe flagged at 2.3:1.

## D-51 Open-source Skill and MCP on main (2026-12-11)
Shipped skills/, plugins/ (including .mcp.json), docs routes and CONTRIBUTING on main so other developers can install without waiting for lane/mcp sandbox merges. CLI remains MIT; app/skill AGPL-3.0.

## D-52 Sources lane bootstrap (2026-12-11)
Providers table + policy gate before any adapter network call. Galleries seed as enabled=false / metadata-only. Never rehost gallery images.

**D-53 Product tokens: Apple minimalism (43b).** `packages/ui/src/tokens.css` and section 30 are the source of truth: white/`#f5f5f7` sunk, ink `#1d1d1f`, one blue accent `#0071e3` / links `#0066cc`, system SF stack for all product UI type (no Fraunces on chrome), 18px card radius, 48px nav. Fly coral/violet and Fraunces display are retired for product surfaces; community seed systems may still use Fraunces as sample brands. Revisit: OG share cards and marketing art if they should match 43b literally (D-press-07 still uses Fraunces in satori).
