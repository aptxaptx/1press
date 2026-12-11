# Requests from lanes to main

Add entries as: `- [lane] what is needed, why, file(s)`. Main ticks them when done.


## tools

- [ ] [tools] Add `"@1press/tools": "workspace:*"` to apps/web/package.json dependencies and `'@1press/tools'` to `transpilePackages` in apps/web/next.config.ts. Why: /tools, /check, /learn and /glossary pages import tool logic from packages/tools. Until then the lane imports through a relative path in `apps/web/app/tools/_lib/tools.ts` (stub). Files: apps/web/package.json, apps/web/next.config.ts.
- [ ] [tools] Global nav: "Learn" -> /learn and "Tools" -> /tools (section 9). Footer or Learn menu link to /glossary terms is optional. Files: global nav component.
- [ ] [tools] Glossary inline linking across the site (P8-14): pattern why points and lesson bodies can wrap text with `linkGlossary()` from `@1press/tools/learn/glossary`; main decides where to apply it on shared pages. The page-level rule is one link per term per page (pass one `alreadyLinked` Set per request).
- [ ] [tools] Sitemaps (phase 5): include /tools, /tools/[tool] (10 ids), /learn, /learn/[track]/[slug] (from `loadLessons()`), /glossary/[term] (from `GLOSSARY`).
