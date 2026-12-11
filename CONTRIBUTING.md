# Contributing to 1press

Thanks for helping keep human taste in AI-built software. This repo is AGPL-3.0 (the npm CLI package `1press` is MIT).

## Ways to contribute

1. **Skill and MCP** — improve prompts, tool guidance, evals and install docs so any LLM client works better with 1press.
2. **Library quality** — taste rules, tagging accuracy, capture bugs (never rehost paid gallery images).
3. **Product** — web UI, workers, Rust MCP service, CLI.
4. **Docs** — tutorials at `/docs/mcp`, `/docs/api`, `/docs/cli`, `/docs/skills`.

## Use the Skill and MCP before you change them

```bash
claude mcp add --transport http 1press https://mcp.1press.com/mcp
npx skills add 1press/1press
# or Claude Code plugin:
# /plugin marketplace add 1press/1press && /plugin install 1press@1press
```

Local MCP (after `cargo run` in `services/mcp` on port 3002):

```bash
claude mcp add --transport http 1press-local http://localhost:3002/mcp
```

## Improve the Skill

1. Edit `skills/1press/SKILL.md` and files under `skills/1press/references/`.
2. Mirror the same tree under `plugins/1press/skills/1press/` (keep them in sync).
3. Add an eval note under `skills/1press/evals/` or update `docs/skill/EVAL.md`.
4. Rebuild the downloadable zip: `(cd skills && zip -qr ../apps/web/public/skills/1press.zip 1press)`.
5. Open a PR describing the failure you saw and the before/after agent behavior.

Tutorial: https://1press.com/docs/skills (or `/docs/skills` locally).

## Improve the MCP

- Server code: `services/mcp` (Rust, axum, rmcp).
- Tool table and client install: `services/mcp/README.md` and `apps/web/app/docs/mcp`.
- Keep every tool read-only except confirmed `press`; always return credit + source link.
- Add/adjust golden search cases in `services/mcp/golden` when ranking changes.

## Dev setup

```bash
cp .env.example .env   # keys optional; mocks cover missing services
npx pnpm@9 install
npx pnpm@9 dev         # http://localhost:3000
bash scripts/check.sh  # section 36 self-check (skip steps with CHECK_SKIP)
```

Details: `docs/SETUP.md`. Product spec: `CLAUDE.md`.

## Rules that are not optional

- No Tailwind in the web app — CSS Modules + `packages/ui` tokens.
- Credit every screen and pattern; no logo reprints.
- Do not scrape or rehost Mobbin / closed gallery full images. Index metadata and deep-link only when policy allows (`CLAUDE.md` section 45).
- Prefer small PRs with tests. New logic gets a Vitest or Rust test.

## License

By contributing you agree your work is licensed under the same terms as the files you touch (AGPL-3.0 for the app and skill; MIT for `packages/cli` unless stated otherwise).
