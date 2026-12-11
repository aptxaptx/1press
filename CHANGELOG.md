# Changelog

## Unreleased

- Live stack pin: Node 24 + pnpm 10.34, Next 16.5 / React 19.3, Rust 1.100, Postgres 16 — see `docs/STACK.md`.
- Skill EVAL scored (1press 2.0 vs baseline 0.5); `docs/lanes/skill.DONE`. Engine P4-12 scale crawl on `onepress_engine` at concurrency 5 / pages 14.
- Open source docs: user-facing README / CONTRIBUTING / `/docs/*` focus on Skill, MCP and CLI only; system map moved to `docs/internal/`.
- Open source: Agent Skill (`skills/1press`), Claude Code plugin + marketplace, `/docs/mcp` `/docs/api` `/docs/cli` `/docs/skills`, CONTRIBUTING.md, `@1press/install` client snippets, downloadable `1press.zip`. P7-03/04/06 ticked.
- Sources (section 45): providers migration, policy-gated adapters, `/sources` pages, vitest policy tests.
- Spec: CLAUDE.md section 30 → Apple-style minimalism (43b); run.sh / MASTER_PROMPT resume + lane merge; section 41 lists design and sources lanes.
- Build plan: 131 tasks across 10 phases with acceptance criteria and tests (docs/PLAN.md), progress checklist, decisions log and setup guide.

## 2026-12-11 Shared web shell
- Design tokens from section 30, self-hosted fonts, light and dark themes with a no-flash toggle.
- UI primitives in packages/ui: buttons, fields, Cmd+K search field, tags, cards, code block with copy, dialog, tabs, tooltip, menu, toast, skeleton, table.
- Original line illustrations: the little press, the roller, empty, error and loading states.
- Global layout: top bar with Press my app, mobile menu, footer, skip link, 404, error and loading pages, /dev/ui kit.
