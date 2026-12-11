# Backend and system status (maintainers only)

Not linked from the public README or `/docs/*`. End users should see Skill + MCP + CLI only.

Honest map of what exists in the repo today (2026-12-11). The product system is largely **built**; deploy, engine scale-out, and finish docs are what remain.

## What is built

| Layer | Path | Status |
| --- | --- | --- |
| Postgres schema + RLS | `packages/db` (28 migrations), local via `scripts/pg.sh` / PGlite mock | Built |
| Taste / prompts / builders | `packages/taste` | Built |
| Tools + Learn logic | `packages/tools` | Built |
| Community domain | `packages/community` | Built |
| CLI (`npx 1press`) | `packages/cli` (MIT) | Built |
| Install snippets | `packages/install` | Built |
| Explorer / capture / queue / scale | `apps/workers` (pipeline, queue, press, discover, flows, sources…) | Built (scale run P4-12 still open) |
| Source providers (OpenRouter-for-design) | `apps/workers/src/sources`, providers migration | Bootstrap built; gallery adapters policy-gated off |
| Rust MCP + REST + OAuth + search | `services/mcp` (`/mcp`, `/v1/*`, hybrid search) | Built |
| Web app | `apps/web` (library, press, systems, learn, tools, docs, sources…) | Built |
| Agent Skill + Claude plugin | `skills/1press`, `plugins/1press`, `.claude-plugin/` | Built on main |
| Public docs for developers | `/docs/mcp`, `/docs/api`, `/docs/cli`, `/docs/skills`, `CONTRIBUTING.md` | Built |

## How the system fits together

```
Browser / AI client
    │
    ├─ apps/web (:3000) ── Next.js UI, auth, /api/*, /media
    │         │
    │         └─ packages/db ── Postgres (RLS)
    │
    ├─ services/mcp (:3002) ── MCP tools + REST /v1 + OAuth
    │         │
    │         └─ same Postgres (search, pulls, keys)
    │
    └─ apps/workers ── Explorer, Press pipeline, source adapters
              │
              └─ Postgres queue (or Upstash Redis when keyed) + ./storage or R2
```

Missing cloud keys do **not** block local runs: see `docs/SETUP.md` (PGlite/Postgres shim, mock AI, local `./storage`, Postgres queue).

## What is not done yet

| Item | Why |
| --- | --- |
| P1-36 Deploy | Needs `VERCEL_TOKEN` / `FLY_API_TOKEN` (or tunnel on a build VM) |
| P4-12 / P4-13 | Engine scale crawl + phase 4 gate on `lane/engine` |
| P7-10 | Phase 7 e2e gate re-run after skill/plugin landed on main |
| S-10 / `sources.DONE` | Sources lane wrap-up |
| `design.DONE` / skill EVAL scores | Visual lane + blind eval table still open |
| F-01 / F-02 | Full time-lapse + `docs/REPORT.md` |

## Run locally

```bash
cp .env.example .env
npx pnpm@9 install
npx pnpm@9 dev                          # web :3000
# optional MCP:
cd services/mcp && PORT=3002 DATABASE_URL=postgres://postgres@127.0.0.1:54322/onepress cargo run
# optional workers:
pnpm --filter @1press/workers worker
```

Progress checklist: `docs/PROGRESS.md`. Product spec: `CLAUDE.md`.
