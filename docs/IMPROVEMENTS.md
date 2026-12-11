# Improvements

Issues logged after 3 failed attempts, and review findings not fixed in their phase. Newest at the top.

None yet.
- [mcp] OAuth: support Client ID Metadata Documents (URL-form client_id, MCP spec 2025-11-25) next to dynamic registration; prune expired oauth_tokens rows nightly; a "connected apps" list on /me/settings to revoke clients.
- [mcp] Rate limits are per Fly machine (in-memory governor). Move to a shared Upstash limiter if abuse shows up.

- [community] /s/[slug]: the master prompt box is narrower than its section and its Copy prompt button floats far right; align both to the section grid.
- [community] Weekly issue figures: Save shows an icon but Collect does not; give the collection control the same icon treatment everywhere.
- [community] Auth: the lane still uses the signed dev cookie in apps/web/lib/community/session.ts (`currentUser`). Swap it for main's session helper when P1-30 lands; e2e `signInAs` will need the same change.
- [community] Token previews on /s/[slug] show light-mode colors in dark mode too; consider following the Light/Dark toggle of the component preview.
