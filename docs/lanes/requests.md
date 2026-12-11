# Requests from lanes to main

Add entries as: `- [lane] what is needed, why, file(s)`. Main ticks them when done.

- [community] Rewrite `/@:handle` and `/@:handle/:path*` to `/u/:handle` and `/u/:handle/:path*` in apps/web/next.config.ts (Next.js treats `@` folders as parallel-route slots). Profiles live in apps/web/app/u/[handle].
- [community] Footer links: /guidelines (code of conduct, credit disputes), /featuring-log, /weekly, /creators, /systems. Nav: Systems -> /systems (lane builds it).
- [community] `packages/db/src/migrate.ts:18` fails `tsc --noEmit` (strict + noUncheckedIndexedAccess): `const [{ has_auth }]` destructures a possibly undefined row. Use `const [row] = ...; const has_auth = row?.has_auth ?? false`. Lane test helpers carry their own runner until then.
- [community] Add `'@1press/community'` to `transpilePackages` in apps/web/next.config.ts. The lane added `"@1press/community": "workspace:*"` to apps/web/package.json dependencies (one line).
- [community] When auth (P1-30) lands, expose a server helper the lanes can call (e.g. `getSessionUser(): {id, email, role, handle} | null` in apps/web/lib/auth.ts). The lane uses a stub in apps/web/lib/community/session.ts until then.
