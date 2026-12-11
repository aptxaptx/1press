# Requests from lanes to main

Add entries as: `- [lane] what is needed, why, file(s)`. Main ticks them when done.

- [mcp] Root package.json script `"search:eval": "cargo test --manifest-path services/mcp/Cargo.toml --test golden -- --nocapture"` and the same line in scripts/check.sh's loop (P1-21 says `pnpm search:eval` runs in the check loop). Until then run the cargo command directly. Files: package.json, scripts/check.sh.
- [mcp] Embeddings: the Rust service embeds queries with fastembed AllMiniLML6V2 (384 dims). Ingestion (engine lane) must write screens.text_embedding with the same model, or vector search will rank nonsense. Only matters when built with `--features fastembed`.
