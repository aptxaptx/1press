# Requests from lanes to main

Add entries as: `- [lane] what is needed, why, file(s)`. Main ticks them when done.


## press

- [ ] [press] Root layout, fonts and global nav (P1-04 to P1-07). The press lane uses an uncommitted local stub `apps/web/app/layout.tsx` for dev and tests only. Files: apps/web/app/layout.tsx.
- [ ] [press] Add "Press my app" nav pill linking to /press, and /benchmark under Community, when the global nav lands. Files: global nav.
- [ ] [press] Auth (P1-30): expose a server helper like `getViewer(): Promise<{ userId: string | null; role }>`; the press lane reads it in apps/web/lib/press/viewer.ts (stubbed as anonymous today) to give members 10 presses a day.
- [ ] [press] Taste rules v1 (P1-12): the press lane has lane-local rules in packages/taste/src/press/score.ts (`scorePage`). When P1-12 lands, either adopt these rules into the shared engine or point scorePage at it; tools lane (taste checker) should share the same engine.
- [ ] [press] Safe fetch and capture (P1-14, engine): the press lane has a press-local safe URL check and capture in apps/workers/src/press/. Engine can lift them into the shared worker; press will switch to the shared one after merge.
- [ ] [press] Media: press files are served by the press lane at /press/media/[...path] from ./storage (D-05). When main builds the shared /media route or R2 driver, press switches its URL builder.
- [ ] [press] Sitemaps (phase 5): include public /r/[id] results with score and /dna/[domain] cards; robots allows /r and /dna, blocks /api.
