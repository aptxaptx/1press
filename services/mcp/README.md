# 1press MCP, REST API and search

One Rust service (axum, rmcp, sqlx, moka) serving the MCP at `/mcp`, the REST API under `/v1` and search. Spec: CLAUDE.md section 22.

## Add it to your AI tool

Claude Code, one command:

```sh
claude mcp add --transport http 1press https://mcp.1press.com/mcp
```

Local development (service on port 3002):

```sh
claude mcp add --transport http 1press-local http://localhost:3002/mcp
```

With an API key for higher limits and your own workspace system, add `--header "Authorization: Bearer 1p_..."`.

## MCP tools

| Tool | Returns |
| --- | --- |
| search_screens(query, filters, limit) | Screens with app, type, thumbnail and credit |
| search_patterns(query, filters, limit) | Curated patterns with a why summary |
| get_pattern(id, tool?) | Tokens, why points, prompt (optionally tuned per tool), image and credit |
| search_systems(query) | Design systems |
| get_system(id, format) | A system as css, json, tailwind, shadcn, react-native, figma, claude-md or cursorrules |
| get_principle(slug) | A lesson summary with example patterns |
| get_my_system(format) | The signed-in member's active workspace system |
| press(url, taste, confirm) | Press my app: score, top marks, tokens, prompt, result page (asks for confirmation first) |
| get_press(id) | A press result |
| check_taste(code, filename, roast) | Score, marks and a fix prompt |

Every tool except press is read-only, every result carries a credit line and a link back, and every item handed out is logged as a pull (source `mcp`, client from clientInfo or the user agent), written in batches every few seconds.

## Run and test

```sh
PORT=3002 DATABASE_URL=postgres://postgres@127.0.0.1:54322/onepress cargo run
cargo test                       # unit + integration (needs local Postgres on 54322)
cd ../../e2e && npx playwright test -c mcp/playwright.config.ts   # official MCP TypeScript client
```

## REST API

Mirror of the tools under `/v1`, documented at `/v1/openapi.json` (OpenAPI 3.1 via utoipa):
`GET /v1/search`, `/v1/patterns`, `/v1/patterns/{id}?tool=`, `/v1/systems`, `/v1/systems/{id}?format=`, `/v1/me/system?format=`, `/v1/principles/{slug}`.

Auth is optional: send `Authorization: Bearer 1p_<prefix>_<secret>` (or `x-api-key`) for the keyed limit and attribution. A present but invalid key is a 401, never silently anonymous. Anonymous callers get RATE_ANON_PER_MIN (30) per visitor, keys and accounts get RATE_KEYED_PER_MIN (600); over the limit is a 429 with `Retry-After`.

API keys: `1p_` + 8 char alphanumeric prefix + `_` + secret. Stored as `prefix` and `secret_hash = hex(sha256(API_KEY_PEPPER + ":" + secret))` in `public.api_keys`; the full key is shown once. Measured on the local seed (debug build): p95 get_pattern 1 ms, uncached search 4 ms.

## Press and check

`press(url, taste, confirm)` queues a Press my app run for the press worker (shared presses table, same cache and daily limits as the site); the first call without `confirm` only describes what will happen. `get_press(id)` reads a result. `check_taste(code, filename?, roast?)` scores code with the site's checker through `INTERNAL_API_URL/api/mcp/check`, or with built-in basic rules when that is not configured. REST: `POST /v1/press`, `GET /v1/press/{id}`, `POST /v1/check`.
