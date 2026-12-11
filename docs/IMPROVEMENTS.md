# Improvements

Issues logged after 3 failed attempts, and review findings not fixed in their phase. Newest at the top.

None yet.
- [mcp] OAuth: support Client ID Metadata Documents (URL-form client_id, MCP spec 2025-11-25) next to dynamic registration; prune expired oauth_tokens rows nightly; a "connected apps" list on /me/settings to revoke clients.
- [mcp] Rate limits are per Fly machine (in-memory governor). Move to a shared Upstash limiter if abuse shows up.

- [engine] Tagger: use the site root URL as a strong "home" signal; about 5 of 103 root pages are tagged pricing, sign-up or other (flows already treat the root as home, D-engine-23).
- [engine] Instagram and Threads (section 21 seed list) are not captured: robots.txt disallows all agents and Meta's notice forbids automated collection. Get them in through a claim, a manual curator upload or written permission.
- [engine] Explore logs (per-page capture and skip lines) only go to the worker's stdout; keep the last run's page list with reasons on the job row so /admin can show per-app detail.
