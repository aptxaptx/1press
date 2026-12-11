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
- [x] P7-03 Claude skill
- [x] P7-04 Claude Code plugin
- [x] P7-05 ChatGPT app
- [x] P7-06 Editor and agent installs
- [x] P7-07 npm CLI
- [x] P7-08 Browser extension
- [x] P7-09 Prompt variants for app builders
- [x] P7-10 Phase 7 gate

## Notes

- Local Postgres (scripts/pg.sh, port 54322) is started by main; the sandbox blocks local TCP, so DB and cargo commands run unsandboxed.
- Rust tests create their own database per test binary (`onepress_mcp_t_<rand>`), apply packages/db/local/supabase_shim.sql + packages/db/migrations/*.sql, then services/mcp/tests/fixtures/seed.sql. Admin URL from TEST_DATABASE_ADMIN_URL (default postgres://postgres@127.0.0.1:54322/postgres).
- 2026-12-11: P7-03/04/06 landed on **main** (`skills/1press`, `plugins/1press`, `.claude-plugin/marketplace.json`, `/docs/*`, `@1press/install`, zip). Rust MCP/REST backend was already built (P1-19…P1-23, P2-10, P7-01/02/05). Remaining: run P7-10 gate, then write `docs/lanes/mcp.DONE`.

## Decisions (lane-local; mirrored to docs/DECISIONS.md as D-mcp-NN)

- D-mcp-07 MCP sessions on for older protocol clients (pull attribution needs clientInfo).
- D-mcp-08 API key format and per-machine rate limits.
- D-mcp-09 press goes through the presses queue; check_taste through /api/mcp/check.
- D-mcp-10 Client IP from one trusted proxy header only.
- D-mcp-11 OAuth: Rust is the authorization server, the web only signs consent; /account/mcp requires sign-in.
- D-mcp-12 ChatGPT app = MCP Apps standard widget on the same server.

## Next steps

**DONE 2026-12-11:** P7-10 gate 3/3 on main (`mcp/gate.config.ts`). Wrote `docs/lanes/mcp.DONE`.

Status: packaging done on main. Only P7-10 left for this lane. Gate: `cd e2e && npx playwright test -c mcp/gate.config.ts` (OAuth/CLI/extension were green 2026-12-11; re-run after skill/plugin merge). Then write `docs/lanes/mcp.DONE`, commit, stop.

Phase 7 split (2026-12-11): subagents on P7-03/04/06 (skills/, plugins/, packages/install, apps/web/app/docs), P7-07 (packages/cli), P7-08 (apps/extension), P7-09 (packages/taste/src/builders); main lane session does P7-05 (ChatGPT widget in Rust) then P7-10 gate (e2e/gates/phase7.spec.ts). Agents do not commit; review and commit each.

P7-01 OAuth design (done):
- Rust `src/oauth.rs`: /.well-known/oauth-protected-resource[/mcp|/account/mcp], /.well-known/oauth-authorization-server, POST /oauth/register (DCR), GET /oauth/authorize (validates client, redirect, PKCE S256, then redirects to the web consent page with an HMAC-signed request token), GET /oauth/approve?approval= (web-signed approval: request token + user id; creates a 10 min code), POST /oauth/token (authorization_code with PKCE, refresh_token rotation), POST /oauth/revoke.
- Shared secret OAUTH_SHARED_SECRET on Rust and web. Web consent page at apps/web/app/oauth/consent (lane-owned), uses getViewer stub until P1-30.
- `/mcp` stays anonymous-friendly (invalid bearer -> HTTP 401 + WWW-Authenticate resource_metadata); `/account/mcp` requires a token (401 triggers OAuth in clients).

## P7-09 builder prompt review

Module: packages/taste/src/builders/index.ts (`BUILDER_TOOLS`, `BUILDER_TOOL_LABELS`, `builderVariants`). Tests and snapshots: packages/taste/test/builders.test.ts. Official docs checked 2026-12-11; URLs are in the module header. Every variant keeps the structure, why points, the full token block and the credit line, and stays under 2,500 characters.

- Lovable. Guidance: say what to build, where it goes and what must stay untouched; name a style direction so it skips the generic look; use real copy; prompt section by section; ask it to ask questions (or use Plan mode) when unclear; project knowledge recommends Tailwind and shadcn/ui; attached screenshots "show Lovable what you mean". Variant: new page and route with everything else unchanged, "ask me before you build", tokens as CSS variables in src/index.css mapped in tailwind.config.ts for shadcn/ui, a named look, real copy, sections built in order, screenshot for layout and spacing only.
- v0. Guidance: be specific about stack, UI preferences and error, empty and loading states; default stack is Next.js, Tailwind and shadcn/ui; design systems say not to use a component or token that cannot be verified; screenshots replicate layout and colors, and the prompt should describe behavior the image does not show. Variant: names the stack, forbids invented components, puts tokens in app/globals.css and maps pattern colors onto shadcn theme variables (--background, --foreground, --primary, --border, --radius) by key name, mobile-first breakpoints, explicit states, screenshot for layout and colors with behavior described in text.
- Bolt. Guidance: treat the prompt as a blueprint; add one feature at a time; "be explicit about what should and shouldn't change"; Plan mode agrees the approach before code; with a design system, reference components by name and restyle without changing layout. Variant: one page, lists the files it will touch before building, explicit do-not-change list (other pages, shared components, data, config), tokens in the global stylesheet and Tailwind theme, reuse existing components by name, sections one at a time.
- Replit. Guidance: plan first in plain language and approve before files change (the Plan toggle is gone); keep steps small; say what should stay the same; use positive language; attach screenshots and say how they support the request; review and test, including mobile layout and unrelated features; checkpoints for rollback. Variant: asks for a plan with files and checks and waits for approval, keeps existing features working, rules phrased positively (no "do not" lines, tested), screenshot explained, ends with a check at 390 and 1440px, a keyboard pass and a regression check on other pages.

Open: main wires `builderVariants` into `buildVariants`/`PROMPT_TOOLS` (request filed in docs/lanes/requests.md); the Rust `get_pattern(id, tool)` already accepts `replit`; the pattern page tool picker follows `PROMPT_TOOLS` once main adds it. Re-check builder docs before launch; they change often.
