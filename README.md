<p align="center"><img src="apps/web/public/illustrations/mascot.webp" width="180" alt="The 1press mascot, a little printing press holding a printed app screen"></p>

# 1press

**Taste, in one press.** The open design reference library: real screens from great apps, why they work, and one line to put them inside your AI.

1press is an open-source, freemium alternative to closed UI libraries, and an OpenRouter for design: one search, API and MCP over every UI/UX source on the internet, credited and linked back to where it came from.

## Use it in your AI (2 minutes)

```bash
# MCP — live library inside your agent
claude mcp add --transport http 1press https://mcp.1press.com/mcp

# Skill — portable know-how (Claude Code plugin)
# /plugin marketplace add 1press/1press && /plugin install 1press@1press

# or any skills CLI
npx skills add 1press/1press
```

| Client | MCP | Skill |
| --- | --- | --- |
| Claude Code | `claude mcp add --transport http 1press https://mcp.1press.com/mcp` | `/plugin marketplace add 1press/1press && /plugin install 1press@1press` |
| Cursor | `{"mcpServers":{"1press":{"url":"https://mcp.1press.com/mcp"}}}` | `npx skills add 1press/1press --agent cursor` |
| ChatGPT / Claude.ai | Add connector / app → MCP URL | Upload [`1press.zip`](https://1press.com/skills/1press.zip) |
| VS Code, Codex, Gemini, Windsurf | See [docs/mcp](https://1press.com/docs/mcp) | See [docs/skills](https://1press.com/docs/skills) |

Tutorial: improve the Skill → [docs/skills](https://1press.com/docs/skills) · REST → [docs/api](https://1press.com/docs/api) · CLI → [docs/cli](https://1press.com/docs/cli)

```bash
npx 1press search dark pricing page with yearly toggle
npx 1press pull linear-inspired
npx 1press check app/page.tsx
```

## What's inside

| Path | What it is |
| --- | --- |
| `apps/web` | Next.js website: library, search, Press my app, systems, learn, tools, docs |
| `apps/workers` | Explorer (crawler and capture), Press workers, source adapters |
| `services/mcp` | Rust MCP server and REST API |
| `packages/*` | Database, design tokens and UI, taste checker, install snippets, CLI |
| `skills/1press` | Agent Skill (`SKILL.md`) for Claude, ChatGPT, Cursor, Codex, Gemini and more |
| `plugins/1press` | Claude Code plugin + marketplace entry |
| `CLAUDE.md` | Full product spec |
| `CONTRIBUTING.md` | How to contribute, especially to the Skill and MCP |

## Run it locally

```bash
cp .env.example .env      # every key is optional; missing services are mocked
npx pnpm@9 install
npx pnpm@9 dev            # http://localhost:3000
```

MCP locally: `cd services/mcp && PORT=3002 DATABASE_URL=… cargo run` then point your client at `http://localhost:3002/mcp`.

The **backend is in this repo** (Postgres schema, workers, Rust MCP/REST/OAuth/search) — map in [`docs/BACKEND.md`](./docs/BACKEND.md). Env mocks: [`docs/SETUP.md`](./docs/SETUP.md). Self-check: `bash scripts/check.sh`.

## Contributing

Read [CONTRIBUTING.md](./CONTRIBUTING.md). Small PRs with tests welcome. Please do **not** scrape or rehost closed gallery screenshots (Mobbin and similar) — deep-link and credit only where policy allows.

## Credit and takedowns

Every screen credits the team that made it and links to the source. Owners can claim or remove their work at `/takedown`.

## License

AGPL-3.0 for the app, Skill and MCP service. The npm CLI package `1press` (`packages/cli`) is MIT. See `LICENSE`.
