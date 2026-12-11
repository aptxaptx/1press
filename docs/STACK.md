# Live tech stack (pinned to current stables)

Versions this repo is built and run on as of 2026-12-11 (America/Toronto). Bump here when you bump the lockfiles.

| Layer | Package / tool | Live version |
| --- | --- | --- |
| Runtime | Node.js | **24.24.0** (engines `>=24`, `.nvmrc`) |
| Package manager | pnpm | **10.34.10** (`packageManager` field) |
| Web framework | Next.js | **16.5.1** |
| UI library | React / React DOM | **19.3.1** |
| Language | TypeScript | **5.9.3** |
| Monorepo | Turborepo | **2.11.14** |
| Tests | Vitest | **2.1.9** |
| E2E / capture | Playwright | **1.66.0** |
| Lint | ESLint 9 + typescript-eslint | **9.39.x** |
| MCP / API | Rust (`rustc` / `cargo`) | **1.100.1** · edition **2024** |
| Database | PostgreSQL + pgvector | **16.16** on `127.0.0.1:54322` |
| DB client (Node) | `postgres` (porsager) | **3.4.x** |
| Queue (default) | Postgres `SKIP LOCKED` | (Redis/Upstash optional) |

## Run on these versions

```bash
nvm use   # or: export PATH="$HOME/.nvm/versions/node/v24.24.0/bin:$PATH"
corepack enable && corepack prepare pnpm@10.34.10 --activate
pnpm install
pnpm --filter @1press/web dev   # :3000
```

MCP service: Rust 1.100+ (`cargo build` / `cargo run` under `services/mcp`).

Deliberately **not** jumped yet (breaking majors): TypeScript 7, ESLint 10, Vitest 5, `postgres` 4. Track in IMPROVEMENTS if you want those next.
