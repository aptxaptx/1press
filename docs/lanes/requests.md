# Requests from lanes to main

Add entries as: `- [lane] what is needed, why, file(s)`. Main ticks them when done.


- [engine] `@1press/taste` should export `scoreSample(sample: PageSample): TasteResult` (P1-12). The engine's score stage calls it through `apps/workers/src/score/index.ts`; until it lands, an interim scorer in that file computes a few of the rules. Files: packages/taste/src/index.ts.
- [engine] Taxonomy seed (P1-11) should include every slug in `apps/workers/src/analyze/vocab.ts` (screen types, UI elements, styles, categories), so tags written by the Explorer resolve to taxonomy rows. Files: packages/db seed.
- [engine] Web app must serve captured images from `./storage` at `/media/<key>` when R2 is not live (D-05). Keys look like `screens/<app>/<hash>/<viewport>-<theme>-full.webp`. Files: apps/web route `/media/[...key]`.
- [engine] Pattern prompt and variant generators (P1-13) should be exported from a package (e.g. `@1press/taste/prompt`) taking tokens, why points and structure. The engine's P1-18 seed uses a local stub in `apps/workers/src/seed/prompt-stub.ts` until then.
- [engine] `packages/db/src/migrate.ts` line 18 (`const [{ has_auth }] = ...`) fails `tsc` under `noUncheckedIndexedAccess`; packages/db typecheck fails too. One-line fix: `const [row] = ...; const has_auth = row?.has_auth ?? false`. Workers tests load the helper through a computed import until then.
