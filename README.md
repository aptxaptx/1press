<p align="center"><img src="apps/web/public/illustrations/mascot.webp" width="180" alt="The 1press mascot, a little printing press holding a printed app screen"></p>

# 1press

**Taste, in one press.** The open design reference library: real screens from great apps, why they work, and one line to put them inside your AI.

1press is an open-source, freemium alternative to closed UI libraries, and an OpenRouter for design: one search, API and MCP over every UI/UX source on the internet, credited and linked back to where it came from.

## What's inside

| Path | What it is |
| --- | --- |
| `apps/web` | Next.js website: library, search, Press my app, systems, learn, tools |
| `apps/workers` | Explorer (crawler and capture), Press workers, source adapters |
| `services/mcp` | Rust MCP server and REST API |
| `packages/*` | Database, design tokens and UI, taste checker, installers, CLI |
| `skills/1press` | The 1press Agent Skill for Claude, ChatGPT, Cursor, Codex, Gemini and more |
| `CLAUDE.md` | The full product spec |

## Use it in your AI

```bash
claude mcp add --transport http 1press https://mcp.1press.com/mcp
npx skills add 1press/1press
```

More clients (Cursor, VS Code, Codex, Gemini, Windsurf, ChatGPT, Claude) are on the home page and at `/docs/mcp`.

## Run it locally

```bash
cp .env.example .env      # every key is optional; missing services are mocked
npx pnpm@9 install
npx pnpm@9 dev            # http://localhost:3000
```

See `docs/SETUP.md` for each service.

## Credit and takedowns

Every screen credits the team that made it and links to the source. Owners can claim or remove their work at `/takedown`.

## License

AGPL-3.0. See `LICENSE`.
