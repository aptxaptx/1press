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

Every tool is read-only, every result carries a credit line and a link back, and every item handed out is logged as a pull (source `mcp`, client from clientInfo or the user agent), written in batches every few seconds.

## Run and test

```sh
PORT=3002 DATABASE_URL=postgres://postgres@127.0.0.1:54322/onepress cargo run
cargo test                       # unit + integration (needs local Postgres on 54322)
cd ../../e2e && npx playwright test -c mcp/playwright.config.ts   # official MCP TypeScript client
```
