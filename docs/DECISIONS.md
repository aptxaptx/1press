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

## Lane: tools

**D-tools-01 Lessons are Markdown with three custom fenced blocks, not MDX.** Files in packages/tools/content/lessons/<track>/<slug>.md with frontmatter, plus ```do, ```dont and ```quiz blocks, parsed by our own small parser into a typed AST and rendered by our components. No HTML passthrough. Why: no next.config change (shared file), content is lintable (reading time 3 to 5 minutes, quiz present, glossary terms exist) and safe. Revisit if creators need components inside lessons.

**D-tools-02 Tool logic lives in a lane-owned package, @1press/tools.** Pure TypeScript with vitest; the web routes stay thin. Until main adds the dependency to apps/web (requests.md), routes import it through one relative-path stub file.

**D-tools-03 Lane exporters until P6-06 lands.** The system exporter needs CSS variables, W3C tokens, Tailwind config, shadcn theme, React Native, Figma tokens, CLAUDE.md and .cursorrules now. The tools lane ships its own format-id based `exportSystem()` in packages/tools/src/exporters.ts; when the community lane's P6-06 exporters land, one of the two is folded into the other at merge time. Every export carries a credit line back to 1press.

**D-tools-04 Icon sets are prebuilt JSON catalogues.** Lucide (ISC), Phosphor regular (MIT) and Heroicons outline (MIT) are converted at build time into packages/tools/data/icons-<set>.json and fetched only by the icon picker page, so no other page ships icon data.

**D-tools-05 The pasted-code checker reads source, not a render.** /check scores pasted CSS, HTML, JSX/TSX (Tailwind classes included) from the text itself; URL checks reuse the main lane's page rules (P1-12) through the worker capture once available, and fall back to fetching the HTML and scoring it as code. Pasted code is only held in memory for the request and stored only when the user shares the result.
