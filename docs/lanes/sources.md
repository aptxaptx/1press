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
- [ ] S-09 Vitest + self-check on changed packages
- [ ] S-10 Lane gate notes + `docs/lanes/sources.DONE`

## Next steps

1. S-01: add `packages/db/migrations/<UTC>_sources_providers.sql` with `providers` and `provider_items`, seed every provider named in section 45 (galleries metadata-only, enabled=false until reviewed).
2. Continue down the checklist; never edit shared search files — file requests instead.

## Decisions

- D-sources-01: Gallery providers default to `may_store=metadata`, `enabled=false` until a human reviews robots/terms.
