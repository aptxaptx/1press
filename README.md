<p align="center"><img src="apps/web/public/illustrations/mascot.webp" width="180" alt="The 1press mascot, a little printing press holding a printed app screen"></p>

# 1press

**Taste, in one press.** Real screens from great apps, why they work, and one line to put them inside your AI — always credited.

## What you get

1. **MCP** — your agent searches the library, pulls patterns and systems, presses a public URL, and taste-checks code  
2. **Skill** — portable know-how so Claude, ChatGPT, Cursor, Codex, Gemini, Windsurf (and any MCP client) know *when* and *how* to use those tools  
3. **CLI** — the same library from the terminal for scripts and CI  

No account required for public search and patterns.

## Install (2 minutes)

```bash
# MCP — live library inside your agent
claude mcp add --transport http 1press https://mcp.1press.com/mcp

# Skill — Claude Code plugin
# /plugin marketplace add 1press/1press && /plugin install 1press@1press

# or any skills CLI
npx skills add 1press/1press
```

| Client | MCP | Skill |
| --- | --- | --- |
| Claude Code | `claude mcp add --transport http 1press https://mcp.1press.com/mcp` | `/plugin marketplace add 1press/1press && /plugin install 1press@1press` |
| Cursor | `{ "mcpServers": { "1press": { "url": "https://mcp.1press.com/mcp" } } }` | `npx skills add 1press/1press --agent cursor` |
| ChatGPT / Claude.ai | Add connector / app → `https://mcp.1press.com/mcp` | Upload [`1press.zip`](https://1press.com/skills/1press.zip) |
| VS Code, Codex, Gemini, Windsurf | [Install guide](https://1press.com/docs/mcp) | [Skill guide](https://1press.com/docs/skills) |

## Try it

Ask your agent:

> Use 1press to find three great pricing pages with a yearly toggle, pick the best pattern, and rebuild ours with credit.

Or from the shell:

```bash
npx 1press search dark pricing page with yearly toggle
npx 1press pattern stripe-pricing-toggle --tool cursor
npx 1press pull linear-inspired
npx 1press check app/page.tsx
```

## Guides

- [MCP — connect every client](https://1press.com/docs/mcp)  
- [Skill — use and improve it](https://1press.com/docs/skills)  
- [CLI](https://1press.com/docs/cli) · [REST API](https://1press.com/docs/api)  
- [Taste standard](https://1press.com/standard)  

Open files in this repo for the Skill: `skills/1press/` · Claude plugin: `plugins/1press/` · How to contribute: [CONTRIBUTING.md](./CONTRIBUTING.md)

## Credit and takedowns

Every result credits the team that made it and links back. Owners can claim or remove work at [1press.com/takedown](https://1press.com/takedown).

## License

AGPL-3.0 for the Skill and hosted product. The npm CLI (`1press`) is MIT. See `LICENSE`.
