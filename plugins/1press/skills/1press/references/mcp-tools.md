# 1press MCP tools (cheat sheet)

Base URL: `https://mcp.1press.com/mcp` (local: `http://localhost:3002/mcp`)

## search_screens

- **Args:** `query` (string), optional filters (platform, screen type, style), `limit`
- **Returns:** screens with app, type, thumbnail URL, credit
- **Tip:** Be specific ("settings billing yearly toggle") not vague ("nice UI")

## search_patterns

- **Args:** `query`, filters, `limit`
- **Returns:** curated patterns with a why summary
- Prefer this when the user wants "the best way to do X"

## get_pattern

- **Args:** `id` or slug, optional `tool` (`claude-code`, `cursor`, `lovable`, `v0`, `bolt`, `replit`)
- **Returns:** tokens, why points, prompt, image, credit
- Always pass `tool` matching the user's editor/builder when known

## search_systems / get_system

- Formats: `css`, `json`, `tailwind`, `shadcn`, `react-native`, `figma`, `claude-md`, `cursorrules`
- Use `get_my_system` when the member has an active workspace system

## press / get_press

- `press` scores a public http(s) URL. First call without `confirm` only describes the run.
- Never press private, localhost, or metadata IPs — the server blocks them.

## check_taste

- Pass source code and optional filename. `roast` for a sharper tone.
- Code is not stored. Fix every serious mark before shipping.
