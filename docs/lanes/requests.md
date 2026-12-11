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
- [ ] [press] Sitemaps (phase 5): include public /r/[id] results with score and /dna/[domain] cards; robots allows /r and /dna, blocks /api.
## tools

- [ ] [tools] Add `"@1press/tools": "workspace:*"` to apps/web/package.json dependencies and `'@1press/tools'` to `transpilePackages` in apps/web/next.config.ts. Why: /tools, /check, /learn and /glossary pages import tool logic from packages/tools. Until then the lane imports through a relative path in `apps/web/app/tools/_lib/tools.ts` (stub). Files: apps/web/package.json, apps/web/next.config.ts.
- [ ] [tools] Global nav: "Learn" -> /learn and "Tools" -> /tools (section 9). Footer or Learn menu link to /glossary terms is optional. Files: global nav component.
- [ ] [tools] Glossary inline linking across the site (P8-14): pattern why points and lesson bodies can wrap text with `linkGlossary()` from `@1press/tools/learn/glossary`; main decides where to apply it on shared pages. The page-level rule is one link per term per page (pass one `alreadyLinked` Set per request).
- [ ] [tools] Sitemaps (phase 5): include /tools, /tools/[tool] (10 ids), /learn, /learn/[track]/[slug] (from `loadLessons()`), /glossary/[term] (from `GLOSSARY`).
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
- Still open on main: P1-11 taxonomy (engine vocab), P1-12 `scoreSample` (one engine for press, tools and engine), P1-13 prompt generators, P1-30 auth `getViewer()`, phase 5 sitemaps.
- [community] Link `/community/moderation` (comments and reports) and `/community/weekly` (write, publish, send weekly issues) from `/curate`; link `/studio/review` (pattern review) and `/creators/review` too.
- [community] Mount `<Analytics />` from apps/web/components/community/Analytics.tsx once in the root layout (cookie-light; no-op without NEXT_PUBLIC_POSTHOG_KEY). Call `track()` from apps/web/lib/community/analytics.ts at search, press, pattern view, pull and sign-up.
- [community] Mount on cards and pattern pages: `SaveButton`, `VoteButton`, `AddToCollection` (state from `socialState()` in apps/web/lib/community/items.ts) and `<Comments itemType itemId viewer path />`. Home and library "trending" sort: `trendingItems(limit, { itemType })` from apps/web/lib/community/trending.ts.
- [community] Account menu: /feed, /me/collections, /me/notifications, /me/privacy, /studio, /brand.
- [community] `.env.example` and docs/SETUP.md: `ONEPRESS_UNSUBSCRIBE_SECRET` (required in production for email), `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`, `RESEND_API_KEY`.
- [community] Root `apps/web/app/loading.tsx` makes every route stream, so `notFound()` and `redirect()` answer HTTP 200 instead of 404/307 (seen on /s/unknown). Consider moving loading.tsx into route groups that need it; matters for SEO (soft 404s).
