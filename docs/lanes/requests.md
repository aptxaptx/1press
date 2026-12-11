# Requests from lanes to main

Add entries as: `- [lane] what is needed, why, file(s)`. Main ticks them when done.

- [community] Rewrite `/@:handle` and `/@:handle/:path*` to `/u/:handle` and `/u/:handle/:path*` in apps/web/next.config.ts (Next.js treats `@` folders as parallel-route slots). Profiles live in apps/web/app/u/[handle].
- [community] Footer links: /guidelines (code of conduct, credit disputes), /featuring-log, /weekly, /creators, /systems. Nav: Systems -> /systems (lane builds it).
- [community] `packages/db/src/migrate.ts:18` fails `tsc --noEmit` (strict + noUncheckedIndexedAccess): `const [{ has_auth }]` destructures a possibly undefined row. Use `const [row] = ...; const has_auth = row?.has_auth ?? false`. Lane test helpers carry their own runner until then.
