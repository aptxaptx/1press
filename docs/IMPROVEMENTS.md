# Improvements

Issues logged after 3 failed attempts, and review findings not fixed in their phase. Newest at the top.

None yet.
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
