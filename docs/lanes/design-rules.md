# Design lane: the approved look, applied everywhere

Source of truth: the approved home page, top bar, ScreenCard and Grid (commits 3c4669d, fb04e96, bb2dc22),
the Fly.io brand layer (commit 142b72d, CLAUDE.md 43a, ref 1press-after-fly-light.png) and
~/1press/docs/design-ref/NOTES.md. Structure is Mobbin (section 43); brand is Fly (43a). Copy onto every page.

## Rules
1. Canvas is plain `var(--canvas)` (white; dark only when picked). Colour comes only from tokens: violet ink `--ink`,
   coral primary `--accent`, violet links `--accent-ink`, lavender tiles `--surface-sunk`. No hard-coded hex in page CSS.
   Gradient + grain bands and hand-drawn illustrations belong to marketing heroes only (home, /press, /about), never library grids.
2. Containers, cards, panels, wells: grey tile `background: var(--surface-sunk)`, `border: 0`,
   `border-radius: var(--radius-card)` (28px) for big tiles, 20px for medium panels, `var(--radius-thumb)` (12px) for small.
   No hairline-bordered boxes. No shadows except floating layers (menus, dialogs, toasts: `var(--shadow-pop)`).
   Interactive tiles hover to `var(--surface-hover)`.
3. Hairlines (`1px solid var(--line)`) are allowed only as row separators in lists/tables and the footer rule.
   Never as a box around content.
4. Buttons: use `buttonClass(...)`/`Button` from `@1press/ui`. Primary = ink pill, secondary = grey pill, ghost = bare.
   One primary per screen. Round icon buttons are 44px grey circles (`surface-sunk`).
5. Chips, tags, filter pills: grey pill (`surface-sunk`, no border, radius-pill, 14px medium, 32-36px tall);
   selected = ink pill (`--accent` bg, `--on-accent` text). Counts inside chips in `--muted`.
6. Tabs: text tabs, muted inactive, ink active with a 2px ink underline (use `Tabs` from @1press/ui or copy its CSS).
   Segmented toggles: grey pill track (`surface-sunk`) with the active segment as a `--canvas` pill (dark: `--surface-hover`).
7. Type: h1/h2 use the serif `--font-head` (Fraunces) at weight 500 (base.css sets this; don't override the family).
   Page H1 40-56px, line-height 1.06. Section H2 24-32px. h3 and everything smaller is `--font-sans` weight 600.
   An optional italic `--accent-ink` second line on marketing H1s only. Metadata 13-14px `--muted`. Label-over-value pairs: 13px muted label, 16px ink value.
   Small grey label above a section (13px muted) instead of eyebrow caps. No uppercase eyebrows.
8. Layout: wrap pages with the existing `Container`; width = `var(--max-width)`, gutter `var(--gutter)`.
   Generous vertical rhythm: 64-96px between sections. Screenshot grids reuse `components/library/Grid` + `ScreenCard`.
9. Screenshots always sit inset on a grey mat tile (see `components/library/Capture` and ScreenCard), radius 12px on the image.
10. Item under a tile: 40px rounded-square icon (12px radius, surface-sunk, initial) + 16px medium name + 14px muted one-liner.
11. Inputs: grey filled fields (`surface-sunk`, no border, radius-pill for search/single-line, 16px radius for textareas),
    focus ring `2px solid var(--focus)`.
12. Code blocks: `surface-sunk` tile, radius 16-20px, no border.
13. Empty states and loading: skeletons are tiles in the exact card shape (tile + icon square + two bars) in `surface-sunk`.
14. Dark mode must work through tokens only. Check both themes.
15. Do not change behavior, data, routes, text content meaning, tests' selectors or accessibility (44px targets, 4.5:1 contrast, visible focus).
