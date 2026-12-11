# Setup (maintainers)

Env keys for running the full product locally. **End users of the open-source Skill/MCP do not need this** — they connect to `https://mcp.1press.com/mcp` and install the Skill (see the root README). Live runtime versions: [`docs/STACK.md`](./STACK.md).

What is mocked today, and what each key turns on. All keys go in `.env` (see `.env.example`). Nothing here blocks the build; each part runs on a local mock until its key exists (docs/DECISIONS.md D-01). Internal system map: `docs/internal/BACKEND.md`.

| Key(s) | Turns on | Mock used until then |
| --- | --- | --- |
| NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, DATABASE_URL | Hosted Postgres, Supabase Auth (magic link, Google, GitHub) | PGlite on port 54329 with an auth shim; dev magic-link mock (D-04, D-07) |
| ANTHROPIC_API_KEY | AI tagging, Press reprints, reviews, brand builder | Heuristic tagger, template reprints, rule-only scoring (D-08) |
| UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN | Redis job queue | Postgres queue with SKIP LOCKED (D-06) |
| R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET | Image storage and CDN | `./storage` served at /media (D-05) |
| FLY_API_TOKEN | Deploying the Rust service and workers | Run locally |
| VERCEL_TOKEN | Preview deploys and staging.1press.com | Local production build plus Cloudflare tunnel (D-09) |
| GITHUB_TOKEN plus a git remote | Pushing, CI, previews per commit | Local commits and tags only (D-03) |
| RESEND_API_KEY, ONEPRESS_UNSUBSCRIBE_SECRET | Email; the secret signs unsubscribe links and is required in production | Local outbox at `storage/outbox/`; a dev secret outside production |
| NEXT_PUBLIC_POSTHOG_KEY, NEXT_PUBLIC_POSTHOG_HOST | Product analytics (cookie-light; host defaults to us.i.posthog.com) | Events logged to console in dev |
| SENTRY_DSN | Error reporting | Structured logs only |

Machine tools missing at planning time:

- Docker: needed only for `supabase start`; PGlite replaces it locally.
- pnpm: use the `packageManager` pin (`pnpm@10.34.10`) via Corepack, or see `docs/STACK.md`.
- flyctl, cloudflared, Supabase CLI: installed into `./.bin` by scripts when needed.

Founder to-dos (human-only, section 39):

- Set the real support email for /about (placeholder `hello@1press.com`).
- Create a GitHub repo and add it as `origin`.
- Register the DMCA agent; legal review of terms and privacy.

## MCP service (mcp lane)

- `INTERNAL_API_URL` (e.g. https://1press.com) and `INTERNAL_API_TOKEN` on the Rust service, and the same `INTERNAL_API_TOKEN` on the web app: check_taste then uses the full checker. Without them it uses built-in basic rules (mock).
- `API_KEY_PEPPER` on the Rust service and the web app (API keys are created on /me/keys and verified by the service). Required in production.
- `PRESS_WAIT_SECS` (default 45): how long the press tool waits for the press worker.
- `TRUSTED_IP_HEADER`: defaults to fly-client-ip on Fly; set it only to a header your own proxy overwrites.

## Auth (main, P1-30)

- `ONEPRESS_SESSION_SECRET` (16+ random characters): signs the session cookie. Required in production.
- Supabase Auth turns on when `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are set. In the Supabase dashboard:
  - Authentication > URL configuration: add `https://<site>/auth/confirm**` and `https://<site>/auth/callback` as redirect URLs.
  - Authentication > Email templates > Magic Link: make the link `{{ .RedirectTo }}&token_hash={{ .TokenHash }}`.
  - Enable the Google and GitHub providers with their client ids.
- Without Supabase keys, development uses the magic link mock: the link appears on /signin and in the server log. `ONEPRESS_ALLOW_MOCK_AUTH=1` allows it on a private staging build only, never on a public one.
- `API_KEY_PEPPER` must be the same value on the web and the Rust service.

## Revalidation (main, P5-09)

- `REVALIDATE_SECRET` (random, 32+ characters) on the web app and the workers, same value.
- `REVALIDATE_URL` on the workers: `https://<site>/api/revalidate`. Without both, pages still refresh on their hourly revalidation.
- `PRESS_HASH_SECRET` (random, 32+ characters): salts the daily visitor hash for press limits. Required in production; without it /press still renders but pressing refuses.

## Workers

Deploy, the queue scaler and dead-letter replay: see apps/workers/README.md.
