# Improvements

Issues logged after 3 failed attempts, and review findings not fixed in their phase. Newest at the top.

None yet.
- [mcp] OAuth: support Client ID Metadata Documents (URL-form client_id, MCP spec 2025-11-25) next to dynamic registration; prune expired oauth_tokens rows nightly; a "connected apps" list on /me/settings to revoke clients.
- [mcp] Rate limits are per Fly machine (in-memory governor). Move to a shared Upstash limiter if abuse shows up.

