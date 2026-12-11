# Lane: mcp

Worktree ~/1press-lanes/mcp, branch lane/mcp, dev port 3002 (Rust service). Rules: CLAUDE.md section 41. Task detail: docs/PLAN.md.

## Tasks

- [x] P1-19 Rust service scaffold
- [x] P1-20 Hybrid search
- [x] P1-21 Golden search set
- [x] P1-22 MCP server
- [x] P1-23 REST API, keys and rate limits
- [x] P2-10 press and check_taste MCP tools
- [x] P7-01 OAuth 2.1
- [x] P7-02 Workspace and get_my_system
- [ ] P7-03 Claude skill
- [ ] P7-04 Claude Code plugin
- [ ] P7-05 ChatGPT app
- [ ] P7-06 Editor and agent installs
- [ ] P7-07 npm CLI
- [ ] P7-08 Browser extension
- [ ] P7-09 Prompt variants for app builders
- [ ] P7-10 Phase 7 gate

## Notes

- Local Postgres (scripts/pg.sh, port 54322) is started by main; the sandbox blocks local TCP, so DB and cargo commands run unsandboxed.
- Rust tests create their own database per test binary (`onepress_mcp_t_<rand>`), apply packages/db/local/supabase_shim.sql + packages/db/migrations/*.sql, then services/mcp/tests/fixtures/seed.sql. Admin URL from TEST_DATABASE_ADMIN_URL (default postgres://postgres@127.0.0.1:54322/postgres).

## Decisions (lane-local; mirrored to docs/DECISIONS.md as D-mcp-NN)

- D-mcp-07 MCP sessions on for older protocol clients (pull attribution needs clientInfo).
- D-mcp-08 API key format and per-machine rate limits.
- D-mcp-09 press goes through the presses queue; check_taste through /api/mcp/check.
- D-mcp-10 Client IP from one trusted proxy header only.
- D-mcp-11 OAuth: Rust is the authorization server, the web only signs consent; /account/mcp requires sign-in.

## Next steps

Phase 7 split (2026-12-11): subagents on P7-03/04/06 (skills/, plugins/, packages/install, apps/web/app/docs), P7-07 (packages/cli), P7-08 (apps/extension), P7-09 (packages/taste/src/builders); main lane session does P7-05 (ChatGPT widget in Rust) then P7-10 gate (e2e/gates/phase7.spec.ts). Agents do not commit; review and commit each.

P7-01 OAuth design (done):
- Rust `src/oauth.rs`: /.well-known/oauth-protected-resource[/mcp|/account/mcp], /.well-known/oauth-authorization-server, POST /oauth/register (DCR), GET /oauth/authorize (validates client, redirect, PKCE S256, then redirects to the web consent page with an HMAC-signed request token), GET /oauth/approve?approval= (web-signed approval: request token + user id; creates a 10 min code), POST /oauth/token (authorization_code with PKCE, refresh_token rotation), POST /oauth/revoke.
- Shared secret OAUTH_SHARED_SECRET on Rust and web. Web consent page at apps/web/app/oauth/consent (lane-owned), uses getViewer stub until P1-30.
- `/mcp` stays anonymous-friendly (invalid bearer -> HTTP 401 + WWW-Authenticate resource_metadata); `/account/mcp` requires a token (401 triggers OAuth in clients).
