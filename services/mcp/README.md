# 1press MCP

Connect your AI to the 1press library: search real UI, pull patterns and systems, press a public URL, taste-check code — every result credited.

## Add it to your AI tool

```sh
claude mcp add --transport http 1press https://mcp.1press.com/mcp
```

With an API key for higher limits and your workspace system:

```sh
claude mcp add --transport http 1press https://mcp.1press.com/mcp \
  --header "Authorization: Bearer 1p_..."
```

Other clients (Cursor, ChatGPT, VS Code, Codex, Gemini, Windsurf): https://1press.com/docs/mcp  
Pair with the Skill: https://1press.com/docs/skills · `npx skills add 1press/1press`

## Tools

| Tool | Returns |
| --- | --- |
| `search_screens` | Screens with app, type, thumbnail and credit |
| `search_patterns` | Curated patterns with a why summary |
| `get_pattern` | Tokens, why points, prompt (optionally tuned per tool), image and credit |
| `search_systems` / `get_system` | Design systems in css, json, tailwind, shadcn, and more |
| `get_my_system` | Your active workspace system (signed in) |
| `get_principle` | A lesson summary with example patterns |
| `press` / `get_press` | Score a public URL (asks for confirmation first) |
| `check_taste` | Score, marks and a fix prompt (code not stored) |

Read-only except confirmed `press`. Every result includes credit and a link back.

## HTTP

Same capabilities under `https://mcp.1press.com/v1` — see https://1press.com/docs/api and `GET /v1/openapi.json`.
