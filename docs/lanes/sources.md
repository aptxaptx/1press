# Lane: sources

Worktree ~/1press-lanes/sources, branch lane/sources, port 3007. Spec: CLAUDE.md section 45 (OpenRouter for design).

## Checklist

- [x] S-01 Providers migration + RLS + seed policy rows
- [x] S-02 Adapter interface + policy gate (refuse without allowed policy)
- [x] S-03 Own provider (`1press`) over Explorer captures
- [x] S-04 Open-source adapters with offline fixtures (shadcn registry, Primer/Carbon metadata, GOV.UK)
- [x] S-05 Gallery adapters as metadata/deep-link stubs (disabled until reviewed)
- [x] S-06 Dedupe (perceptual hash + URL) and ranking
- [x] S-07 `/sources` and `/sources/[provider]` pages
- [x] S-08 `/api/sources` JSON for status; request MCP provider field via requests.md
- [x] S-09 Vitest + self-check on changed packages
- [ ] S-10 Lane gate notes + `docs/lanes/sources.DONE`

## Next steps

1. S-10: senior review of /sources + adapters, write `docs/lanes/sources.DONE`, stop.
2. Main still owns shared search provider filter / open-license toggle and MCP `provider` field (see requests.md).

## Decisions

- D-sources-01: Gallery providers default to `may_store=metadata`, `enabled=false` until a human reviews robots/terms.
