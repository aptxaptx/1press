# Writing a hub intro

Every SEO hub (`/examples/<type>`, `/ui-elements/<element>`, `/flows/type/<flow>`) can open with a short intro by a curator: what makes this kind of screen good, with 3 annotated best examples. Without an intro the hub shows only the grid. Intros are never generated (section 25).

1. Create `apps/web/content/hubs/<kind>/<slug>.md`, where kind is `examples`, `ui-elements` or `flows` and slug is the hub's URL slug (for /examples/pricing: `content/hubs/examples/pricing.md`).
2. First line, optional: `author: Your Name`.
3. Then 80 to 200 words in plain sentences: what this screen has to do, and what the best ones get right. No hype words, no emoji (section 4).
4. Embed at least 3 library screens, each on its own line with the reason as alt text:
   `![One filled button marks the plan most people should pick](screen:<screen uuid>)`
   Copy the uuid from the screen page URL (/screens/<uuid>). Unpublished screens are dropped, and an intro with fewer than 3 visible examples is not shown.
5. Supported markdown: paragraphs, `## headings`, lists, **bold**, *italic*, links. Same subset as weekly breakdowns.
6. Commit. The hub picks it up on the next revalidation (within an hour, or right away through the revalidate endpoint).
