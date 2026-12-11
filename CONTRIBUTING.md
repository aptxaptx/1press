# Contributing to 1press

Thanks for helping keep human taste in AI-built software. This guide is for people who **use and improve the Skill and MCP** — the part other developers care about.

## Use it first

```bash
claude mcp add --transport http 1press https://mcp.1press.com/mcp
npx skills add 1press/1press
```

Or the Claude Code plugin: `/plugin marketplace add 1press/1press && /plugin install 1press@1press`

Guides: [MCP](https://1press.com/docs/mcp) · [Skill tutorial](https://1press.com/docs/skills) · [CLI](https://1press.com/docs/cli)

## Improve the Skill (most useful PRs)

When the agent misses (wrong tool, weak query, missing credit):

1. Edit `skills/1press/SKILL.md` and/or `skills/1press/references/`.
2. Keep `plugins/1press/skills/1press/` in sync with the same tree.
3. Add a short note under `skills/1press/evals/` describing the prompt and expected tool use.
4. Refresh the download zip: `(cd skills && zip -qr ../apps/web/public/skills/1press.zip 1press)`.
5. Open a PR with before/after agent behavior.

Do **not** put secrets, private URLs, or rehosted gallery screenshots in the Skill.

## Improve install docs

Client install snippets live in `packages/install` and power the home page plus `/docs/mcp` and `/docs/skills`. Keep every major client working with one copy-paste line.

## Rules

- Credit every pattern and screen; never strip attribution.
- Do not scrape or rehost closed gallery images (Mobbin and similar). Deep-link only.
- Prefer small PRs that make agents better for end users.

## License

By contributing you agree your work is licensed under the same terms as the files you touch (AGPL-3.0 for the Skill; MIT for `packages/cli` unless stated otherwise).
