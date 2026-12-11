# Requests from lanes to main

Add entries as: `- [lane] what is needed, why, file(s)`. Main ticks them when done.


- [engine] `@1press/taste` should export `scoreSample(sample: PageSample): TasteResult` (P1-12). The engine's score stage calls it through `apps/workers/src/score/index.ts`; until it lands, an interim scorer in that file computes a few of the rules. Files: packages/taste/src/index.ts.
- [engine] Taxonomy seed (P1-11) should include every slug in `apps/workers/src/analyze/vocab.ts` (screen types, UI elements, styles, categories), so tags written by the Explorer resolve to taxonomy rows. Files: packages/db seed.
- [engine] Web app must serve captured images from `./storage` at `/media/<key>` when R2 is not live (D-05). Keys look like `screens/<app>/<hash>/<viewport>-<theme>-full.webp`. Files: apps/web route `/media/[...key]`.
- [engine] Pattern prompt and variant generators (P1-13) should be exported from a package (e.g. `@1press/taste/prompt`) taking tokens, why points and structure. The engine's P1-18 seed uses a local stub in `apps/workers/src/seed/prompt-stub.ts` until then.
- [engine] `packages/db/src/migrate.ts` line 18 (`const [{ has_auth }] = ...`) fails `tsc` under `noUncheckedIndexedAccess`; packages/db typecheck fails too. One-line fix: `const [row] = ...; const has_auth = row?.has_auth ?? false`. Workers tests load the helper through a computed import until then.
## press

- [ ] [press] Root layout, fonts and global nav (P1-04 to P1-07). The press lane uses an uncommitted local stub `apps/web/app/layout.tsx` for dev and tests only. Files: apps/web/app/layout.tsx.
- [ ] [press] Add "Press my app" nav pill linking to /press, and /benchmark under Community, when the global nav lands. Files: global nav.
- [ ] [press] Auth (P1-30): expose a server helper like `getViewer(): Promise<{ userId: string | null; role }>`; the press lane reads it in apps/web/lib/press/viewer.ts (stubbed as anonymous today) to give members 10 presses a day.
- [ ] [press] Taste rules v1 (P1-12): the press lane has lane-local rules in packages/taste/src/press/score.ts (`scorePage`). When P1-12 lands, either adopt these rules into the shared engine or point scorePage at it; tools lane (taste checker) should share the same engine.
- [ ] [press] Safe fetch and capture (P1-14, engine): the press lane has a press-local safe URL check and capture in apps/workers/src/press/. Engine can lift them into the shared worker; press will switch to the shared one after merge.
- [ ] [press] Media: press files are served by the press lane at /press/media/[...path] from ./storage (D-05). When main builds the shared /media route or R2 driver, press switches its URL builder.
- [ ] [press] Shared /media route: block keys under `press/uploads/` (private screenshot inputs; see D-press-06). Files: apps/web/lib/media.ts.
- [ ] [press] Nav or footer link to /dna (Taste DNA lookup) under Tools or Product. Files: apps/web/lib/nav.ts.
- [ ] [press] Sitemaps (phase 5): include public /r/[id] results with score and /dna/[domain] cards; robots allows /r and /dna, blocks /api.
## tools

- [x] [tools] Add `"@1press/tools": "workspace:*"` to apps/web/package.json dependencies and `'@1press/tools'` to `transpilePackages` in apps/web/next.config.ts. Why: /tools, /check, /learn and /glossary pages import tool logic from packages/tools. Until then the lane imports through a relative path in `apps/web/app/tools/_lib/tools.ts` (stub). Files: apps/web/package.json, apps/web/next.config.ts.
- [x] [tools] Global nav: "Learn" -> /learn and "Tools" -> /tools (section 9). Footer or Learn menu link to /glossary terms is optional. Files: global nav component.
- [ ] [tools] Glossary inline linking across the site (P8-14): pattern why points and lesson bodies can wrap text with `linkGlossary()` from `@1press/tools/learn/glossary`; main decides where to apply it on shared pages. The page-level rule is one link per term per page (pass one `alreadyLinked` Set per request).
- [ ] [tools] Sitemaps (phase 5): include /tools, /tools/[tool] (10 ids), /learn, /learn/[track]/[slug] (from `loadLessons()`), /glossary/[term] (from `GLOSSARY`).
- [ ] [tools] Tokens (section 30 accessibility): `--success` #1f8a5b is 4.33:1 on #ffffff (3.90 on canvas) and `--warning` #b7791f is 3.64:1, below the 4.5:1 text rule. Suggest darkening the light values (for example success #1a7a50, warning #94600f) in tokens.css. Lane workaround: lesson Do/Don't labels stay ink with a colored dot. Files: packages/ui/src/tokens.css.
- [ ] [tools] Phase gate: e2e/gates/phase8.spec.ts runs with `npx playwright test -c tools/playwright.config.ts` from e2e/ (base URL 3004); point it at 3000 after merge and tag `phase-8` when green on main.
- [ ] [tools] Auth: swap `currentUserId()` in apps/web/app/tools/_lib/session.ts for main's viewer helper (P1-30) when it lands; /check share, tool saves and Learn sync all go through it.
- [community] Rewrite `/@:handle` and `/@:handle/:path*` to `/u/:handle` and `/u/:handle/:path*` in apps/web/next.config.ts (Next.js treats `@` folders as parallel-route slots). Profiles live in apps/web/app/u/[handle].
- [community] Footer links: /guidelines (code of conduct, credit disputes), /featuring-log, /weekly, /creators, /systems. Nav: Systems -> /systems (lane builds it).
- [community] `packages/db/src/migrate.ts:18` fails `tsc --noEmit` (strict + noUncheckedIndexedAccess): `const [{ has_auth }]` destructures a possibly undefined row. Use `const [row] = ...; const has_auth = row?.has_auth ?? false`. Lane test helpers carry their own runner until then.
- [community] Add `'@1press/community'` to `transpilePackages` in apps/web/next.config.ts. The lane added `"@1press/community": "workspace:*"` to apps/web/package.json dependencies (one line).
- [community] When auth (P1-30) lands, expose a server helper the lanes can call (e.g. `getSessionUser(): {id, email, role, handle} | null` in apps/web/lib/auth.ts). The lane uses a stub in apps/web/lib/community/session.ts until then.

## main: done (2026-12-11)

- Shared shell landed (P1-04 to P1-07): root layout, fonts, tokens, global nav with Library, Press, Systems, Learn, Tools and the violet Press my app pill; footer with /benchmark, /weekly, /creators, /systems, /collections, /guidelines, /featuring-log. Press lane: drop your local layout stub.
- `packages/db/src/migrate.ts` noUncheckedIndexedAccess fix landed; db typecheck is green. Lanes can drop computed-import workarounds.
- `@1press/tools` and `@1press/community` are web dependencies and in `transpilePackages`.
- `/@:handle` and `/@:handle/:path*` rewrite to `/u/...` in apps/web/next.config.ts.
- Shared `/media/[...key]` route serves ./storage (D-05); use `mediaUrl(key)` from apps/web/lib/media.ts. Press lane can switch from /press/media.
- P1-11 taxonomy landed: `@1press/db/taxonomy` (TAXONOMY, taxonomyLeaves, seedTaxonomy). Still open on main: P1-12 `scoreSample` (one engine for press, tools and engine), P1-13 prompt generators, P1-30 auth `getViewer()`, phase 5 sitemaps.
- [ ] [engine] Element crops in search (P4-05): `element_crops` rows (element_type, bbox, image_url, 512-d CLIP `embedding`) are now written by the Explorer. Search (web and Rust service) and the /ui-elements/[element] hubs should query them by `element_type` and by image embedding, linking each crop to its screen.

## mcp

- [x] [mcp] Root package.json script `"search:eval": "cargo test --manifest-path services/mcp/Cargo.toml --test golden -- --nocapture"` and the same line in scripts/check.sh's loop (P1-21 says `pnpm search:eval` runs in the check loop). Until then run the cargo command directly. Files: package.json, scripts/check.sh.
- [mcp] Embeddings: the Rust service embeds queries with fastembed AllMiniLML6V2 (384 dims). Ingestion (engine lane) must write screens.text_embedding with the same model, or vector search will rank nonsense. Only matters when built with `--features fastembed`.
- [ ] [tools] Pattern pages and MCP why points: link each `why[].principle` with `principleHref(slug)` from `@1press/tools/learn/client` (resolves to a lesson or glossary term, falls back to /learn). New principle slugs need an entry in packages/tools/src/learn/principles.ts; a test lists the slugs the seed patterns use. Engine and mcp lanes: please stick to that vocabulary.

## main -> engine (2026-12-11)
- Done on main: root .gitignore now ignores only `/storage/`, so `apps/workers/src/storage/index.ts` is tracked. Main copied your current file in; merge main and commit any later edits to it.
- [mcp] /me/keys (account pages): create API keys in the format the Rust service verifies: full key `1p_<8 alphanumeric prefix>_<base64url secret, 32 chars>`, store `prefix` and `secret_hash = hex(sha256(API_KEY_PEPPER + ":" + secret))` in public.api_keys, show the key once. The web app needs the same API_KEY_PEPPER env var as the service. Revoke sets revoked_at. Reference: services/mcp/src/auth.rs (`new_api_key`, `hash_secret`).
- main -> all lanes (2026-12-11): main now runs `prettier --write .` after each merge and check.sh fails on any unformatted file. Run `./node_modules/.bin/prettier --write <your files>` before committing to avoid merge conflicts.
- [mcp] Auth (P1-30): the OAuth consent page `apps/web/app/oauth/consent` and its decide route read the member from `getViewer()` in apps/web/lib/press/viewer.ts (dev cookie stub). Point them at the real session helper when it lands, and make `/signin?next=` return to the consent page. Env on the web: `OAUTH_SHARED_SECRET` (same value as the Rust service) and `MCP_PUBLIC_URL` (e.g. https://mcp.1press.com).

- main -> press, tools, engine (2026-12-11): P1-12 landed. `import { scoreSample, TASTE_RULES, tasteRule } from '@1press/taste'`. scoreSample wraps the press engine and returns canonical kebab-case rule ids (`touch-targets`, `type-scale`, `hype-copy`...) with /learn slugs that resolve to real lessons. Press: call scoreSample instead of scorePage in the pipeline so result pages link to real lessons. Tools: map the code checker's rule ids and learn slugs through `tasteRule(id)` (missing-states and alt-text are in CODE_ONLY_RULES). Engine: score screens with scoreSample.
- main -> engine, mcp (2026-12-11): P1-13 landed in `@1press/taste` (prompt.ts): buildPrompt, buildVariants, PROMPT_TOOLS, creditLine, tokensToCss, tokensToJson, same signatures as apps/workers/src/seed/prompt-stub.ts. Engine: switch the import to `@1press/taste` and delete the stub.
- [ ] [engine] Curator queue for Explorer candidates (P4-06, for main's P1-31 /curate): list `screens where score_route = 'candidate' and status = 'published'` ordered by `rubric_avg desc` as "Featured candidates", showing rubric, rubric_note and taste_marks; "Make pattern" turns one into a draft pattern. Screens with `score_route = 'reference'` must never be featured. Low-confidence tags remain `tag_confidence < 0.6`.
- [ ] [engine] Current screens only (P4-07): library, search (web and Rust service), hubs and sitemaps should filter `screens.superseded_at is null`. Superseded rows are app history for /a/[slug]/history, grouped by `app_version_id` (app_versions.diff_summary explains each change). Redesign watch drafts are in `redesign_posts` (status draft) for /curate; published ones can feed the Redesign watch posts in section 26.
- [ ] [engine] Docs: link apps/workers/README.md (workers deploy, scaler, dead-letter replay) from docs/SETUP.md.
- [mcp] /me/workspace (lane-built, apps/web/app/me/workspace) reads the member through `workspaceUserId()` in its `_data.ts`, which accepts either lane's dev session until P1-30. Point it at the real session helper. Account nav should link "Workspace" to /me/workspace.

- [mcp] P7-09: wire builderVariants() from packages/taste/src/builders into buildVariants() and PROMPT_TOOLS (adds replit) so seeded and new patterns store tuned builder variants. Files: packages/taste/src/prompt.ts, apps/workers/src/seed/patterns.ts.
- [mcp] Browser extension (P7-08, apps/extension) needs the Taste DNA API to carry the card. In `apps/web/app/api/press/dna/[domain]/route.ts`, when the row has data, add `card: { summary, score, palette: readPalette(row.palette), type: readType(row.type), rhythm: readRhythm(row.rhythm), taste: { id, label } | null, captured_at }` to the 200 body, and let a missing or stale card be queued from the API (e.g. `POST` calling `ensureDna`, same hourly guard, 202 `{ status: 'queued' }`). Until then the extension queues a card by loading `/dna/<domain>` once and, for a done card without `card`, shows a link to the full card. No CORS change needed: the extension's host permission covers https://1press.com.
- [mcp] /submit (P1-31): prefill the URL field from `?url=` (the extension's "Save to 1press" opens `https://1press.com/submit?url=<page url>`); signed-out visitors should land on `/signin?next=<that same /submit?url=… path>` so the URL survives sign-in.
- [mcp] Add `**/dist` (or `apps/extension/dist`) to the root .prettierignore. The extension builds to apps/extension/dist (gitignored in apps/extension/.gitignore), but root `prettier --check .` only reads the root ignore files, so a local build fails the format check.
- [mcp] P7-07 npm CLI (packages/cli, package name `1press`) builds to packages/cli/dist. Please add `dist` to the root .prettierignore (and `dist/` to the root .gitignore if you prefer that over the nested packages/cli/.gitignore). Without it, `prettier --list-different .` in scripts/check.sh flags the compiled JS after any `turbo run build`. ESLint already ignores `**/dist/**`.
- Still open on main: P1-11 taxonomy (engine vocab), P1-12 `scoreSample` (one engine for press, tools and engine), P1-13 prompt generators, P1-30 auth `getViewer()`, phase 5 sitemaps.
- [community] Link `/community/moderation` (comments and reports) and `/community/weekly` (write, publish, send weekly issues) from `/curate`; link `/studio/review` (pattern review) and `/creators/review` too.
- [community] Mount `<Analytics />` from apps/web/components/community/Analytics.tsx once in the root layout (cookie-light; no-op without NEXT_PUBLIC_POSTHOG_KEY). Call `track()` from apps/web/lib/community/analytics.ts at search, press, pattern view, pull and sign-up.
- [community] Mount on cards and pattern pages: `SaveButton`, `VoteButton`, `AddToCollection` (state from `socialState()` in apps/web/lib/community/items.ts) and `<Comments itemType itemId viewer path />`. Home and library "trending" sort: `trendingItems(limit, { itemType })` from apps/web/lib/community/trending.ts.
- [community] Account menu: /feed, /me/collections, /me/notifications, /me/privacy, /studio, /brand.
- [community] `.env.example` and docs/SETUP.md: `ONEPRESS_UNSUBSCRIBE_SECRET` (required in production for email), `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`, `RESEND_API_KEY`.
- [community] Root `apps/web/app/loading.tsx` makes every route stream, so `notFound()` and `redirect()` answer HTTP 200 instead of 404/307 (seen on /s/unknown). Consider moving loading.tsx into route groups that need it; matters for SEO (soft 404s).
- [ ] [engine] Heads-up: `apps/web/test/library-params.test.ts` fails after the latest main merge (`toSearch(EMPTY_QUERY)` returns `?sort=relevance`, test expects ''). Main's file; not touched by the engine lane.
- [ ] [engine] /admin (P4-10) and /admin/gold (P4-11) are on lane/engine. Link "Admin" from the staff part of the account menu (admins only) and "Gold labels" from /curate (curators). The admin dashboard reads press spend through `admin_press_spend()` (migration 20261211230000_engine_admin_press_spend.sql).
- [ ] [engine] Local seed: make sure `seedTaxonomy` runs on fresh databases (the engine lane database had no taxonomy rows, so nothing caught flow types outside the taxonomy). The phase 4 gate now checks flow types against the taxonomy table.
