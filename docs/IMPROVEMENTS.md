# Improvements

Issues logged after 3 failed attempts, and review findings not fixed in their phase. Newest at the top.

- [mcp] Local MCP must set `INTERNAL_API_URL` (and matching `INTERNAL_API_TOKEN` in production) to the web app or `check_taste` falls back to built-in basic rules that miss contrast. Documented in SETUP; wire it in `scripts/deploy.sh` / runbooks so agents do not score against the mock by accident.
- [mcp] OAuth: support Client ID Metadata Documents (URL-form client_id, MCP spec 2025-11-25) next to dynamic registration; prune expired oauth_tokens rows nightly; a "connected apps" list on /me/settings to revoke clients.
- [mcp] Rate limits are per Fly machine (in-memory governor). Move to a shared Upstash limiter if abuse shows up.

- [engine] Tagger: use the site root URL as a strong "home" signal; about 5 of 103 root pages are tagged pricing, sign-up or other (flows already treat the root as home, D-engine-23).
- [engine] Instagram and Threads (section 21 seed list) are not captured: robots.txt disallows all agents and Meta's notice forbids automated collection. Get them in through a claim, a manual curator upload or written permission.
- [engine] Explore logs (per-page capture and skip lines) only go to the worker's stdout; keep the last run's page list with reasons on the job row so /admin can show per-app detail.
- [community] /s/[slug]: the master prompt box is narrower than its section and its Copy prompt button floats far right; align both to the section grid.
- [community] Weekly issue figures: Save shows an icon but Collect does not; give the collection control the same icon treatment everywhere.
- [community] Auth: the lane still uses the signed dev cookie in apps/web/lib/community/session.ts (`currentUser`). Swap it for main's session helper when P1-30 lands; e2e `signInAs` will need the same change.
- [community] Token previews on /s/[slug] show light-mode colors in dark mode too; consider following the Light/Dark toggle of the component preview.
- [main] JS budget: React DOM and the Next runtime alone are about 125 KB gzip (108 KB brotli) per page, above section 31's 100 KB. Options if the founder wants the literal budget: Preact compat is not supported by the App Router; the realistic lever is keeping app JS near zero on public pages (D-45). Revisit when React or Next ship a smaller client runtime.
- [main, phase 1 review] Library at 390px: cards are one column with small screenshots and a long scroll (36 per page); try two columns of cropped thumbnails on phones, measure tap accuracy first.
- [main, phase 1 review] Pattern page "0 pulls" on new or featured patterns reads as a negative signal; hide the count below 5 and show "New" instead.
- [main, phase 1 review] Home "Captured from N apps" lists every app including thin ones (1 screen); show apps with 6+ pages first and fold the rest behind "and N more".
- [main, phase 1 review] Dev-mode e2e is load-sensitive (one dev server shared by 7 workers). Run the CI loop's e2e against the production build on :3100 so timings mean something.
- [main] P1-36: no public preview yet. Needs VERCEL_TOKEN and FLY_API_TOKEN in .env, or approval to run `ONEPRESS_TUNNEL=1 bash scripts/deploy.sh` on a build VM (it publishes the local server).
- [main, P5-09 audit] These public dynamic routes have no generateStaticParams, so they render on every request: /u/[handle], /weekly/[issue], /collections/[id], /benchmark/[month], /dna/[domain], /s/[slug]/export. Most read the session for follow/save state; move that state into a client island so the page itself can be static (section 31).
- [main, phase 5 review] Human-only: submit https://1press.com/sitemap.xml to Search Console and Bing; write intros for /examples/pricing, /examples/sign-in, /flows/type/sign-up first (biggest hubs).
- [main, phase 5 review] Hubs show 36 items then link to the library; for hubs past 36 items, add a second static page (/examples/pricing/page/2) so all items are crawlable without query strings.
- (main, 2026-12-11) Two safe-URL checks (apps/workers/src/press/safe-url.ts and the engine's safe fetch) and two media routes (/press/media and /media). Both pairs are tested and work; fold them into one shared module and one route before scaling workers.
