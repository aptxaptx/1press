# Production setup (no LLM)

1press runs without model APIs. Tagging is heuristic; Press reprints use the deterministic template renderer.

## Stack

| Piece | Where | What you configure |
| --- | --- | --- |
| Web app | Cursor Apps (`pnpm build` / publish) | Secrets below; Postgres via `cursor-app.json` |
| Member auth | Supabase Auth | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |
| Search / MCP | Fly.io (`services/mcp`) | Deploy app; set `SEARCH_API_URL` on the web app |
| Session / API keys | Same secrets on web + MCP | `API_KEY_PEPPER`, `INTERNAL_API_TOKEN`, `OAUTH_SHARED_SECRET` |

Do **not** set `ANTHROPIC_API_KEY`. Confirm its removal in [Apps > App Secrets](https://cursor.com/dashboard/apps/security/secrets).

## One command

```bash
bash scripts/setup-production.sh
```

That writes self-chosen secrets to `.cache/app-secrets.env` (gitignored). With `FLY_API_TOKEN` in the environment it also deploys `onepress-mcp` on Fly and fills `SEARCH_API_URL`.

## Secrets (secure form only)

Add each name in [Apps > App Secrets](https://cursor.com/dashboard/apps/security/secrets). The published app picks them up once set. Never paste values into chat.

| Secret | What it is |
| --- | --- |
| `SUPABASE_URL` | Supabase project URL from Project Settings → API |
| `SUPABASE_ANON_KEY` | Supabase anon (public) key from the same page |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service_role key (server only) from that page |
| `API_KEY_PEPPER` | Any long random string; must match the value on Fly MCP |
| `INTERNAL_API_TOKEN` | Any long random string; shared by web and MCP for internal calls |
| `REVALIDATE_SECRET` | Any long random string; protects `/api/revalidate` |
| `PRESS_HASH_SECRET` | Any long random string; salts daily press visitor limits |
| `OAUTH_SHARED_SECRET` | Any long random string; MCP OAuth state |
| `SEARCH_API_URL` | Public Fly MCP origin, e.g. `https://onepress-mcp.fly.dev` (no path) |

`DATABASE_URL` is set by the host from `cursor-app.json`. Do not bind it.

## Supabase dashboard

1. Create a project at [supabase.com/dashboard](https://supabase.com/dashboard).
2. Authentication → URL configuration: allow your Cursor Apps origin, plus `/auth/callback` and `/auth/confirm**`.
3. Email templates → Magic Link: link target `{{ .RedirectTo }}&token_hash={{ .TokenHash }}`.
4. Enable Google / GitHub providers if you want social sign-in.
5. Copy URL + keys into App Secrets (names above — not `NEXT_PUBLIC_*`).

Without Supabase keys, private Cursor Apps still use Cursor sign-in (`/auth/cursor`). Supabase adds magic link and social providers inside the product.

## Fly MCP

```bash
export FLY_API_TOKEN=…   # https://fly.io/user/personal_access_tokens
bash scripts/setup-production.sh
# or: fly deploy -c services/mcp/fly.toml services/mcp
```

Set the same `API_KEY_PEPPER`, `INTERNAL_API_TOKEN`, and `OAUTH_SHARED_SECRET` on the Fly app as on the web app. Point `SEARCH_API_URL` at the Fly HTTPS origin.

## Build / migrate

`pnpm build` runs `scripts/migrate.mjs` then `next build`. Migrations live in top-level `migrations/` and apply against the host `DATABASE_URL` before static generation.
