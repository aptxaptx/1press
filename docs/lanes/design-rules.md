# Design lane: the approved look, applied everywhere

Source of truth: CLAUDE.md section 30 and 43b (Apple-style minimalism), section 43 (Mobbin library structure),
and `docs/design-ref/1press-after-apple-light.png`. Structure is Mobbin; product chrome is minimal white/dark with one blue accent.

## Rules

1. Canvas is plain `var(--canvas)` (#ffffff light; #000 when dark is picked). Colour comes only from tokens: ink `--ink`,
   blue primary `--accent`, link blue `--accent-ink`, sunk bands `--surface-sunk` (#f5f5f7). No hard-coded hex in page CSS.
   No coral, violet brand, decorative gradients, grain bands or marketing illustrations on product/library surfaces.
2. Containers, cards, panels, wells: sunk mat `background: var(--surface-sunk)` on library grids where needed;
   cards/panels often sit on `--surface` with hairline `1px solid var(--line)` or no border per component.
   `border-radius: var(--radius-card)` (18px) for cards/tiles; `var(--radius-thumb)` (12px) for screenshots.
   Shadows only on floating layers (menus, dialogs, toasts: `var(--shadow-pop)`).
   Interactive tiles hover to `var(--surface-hover)`.
3. Hairlines (`1px solid var(--line)`) are allowed as row separators in lists/tables, nav bottom edge, and footer rules.
   Avoid boxing every block in a bordered rectangle.
4. Buttons: use `buttonClass(...)`/`Button` from `@1press/ui`. Primary = blue pill (`--accent`, `--on-accent` text),
   secondary = grey pill on `--surface-sunk`, ghost = bare link ink. One primary per screen.
   Round icon buttons are 44px grey circles (`surface-sunk`).
5. Chips, tags, filter pills: grey pill (`surface-sunk`, no border, radius-pill, 14px medium, 32–36px tall);
   selected = blue or ink pill (`--accent` bg, `--on-accent` text). Counts inside chips in `--muted`.
6. Tabs: text tabs, muted inactive, ink active with a 2px ink or accent underline (use `Tabs` from @1press/ui or copy its CSS).
   Segmented toggles: grey pill track (`surface-sunk`) with the active segment as a `--canvas` pill (dark: `--surface-hover`).
7. Type: h1/h2 use `--font-head` (same system SF stack as body) at weight 600. Page H1 40–56px, tight tracking.
   Section H2 24–32px. h3 and smaller stay sans weight 600. Metadata 13–14px `--muted`.
   Label-over-value pairs: 13px muted label, 16px ink value. No Fraunces or other serif on product UI. No uppercase eyebrows.
8. Layout: wrap pages with the existing `Container`; width = `var(--max-width)`, gutter `var(--gutter)`.
   Generous vertical rhythm: 64–96px between sections. Screenshot grids reuse `components/library/Grid` + `ScreenCard`.
9. Screenshots sit inset on a sunk mat tile where the card pattern uses it; 12px radius on the image.
10. Item under a tile: 40px rounded-square icon (12px radius, surface-sunk, initial) + 16px medium name + 14px muted one-liner.
11. Inputs: filled fields on `--surface-sunk` or white with line border; radius-pill for search, `--radius-control` for textareas;
    focus ring `2px solid var(--focus)`.
12. Code blocks: `--surface-sunk` tile, ~16–18px radius, optional hairline border.
13. Empty states and loading: skeletons match card shape in `surface-sunk`.
14. Sticky nav ~48px (`--nav-height`), translucent bar, 13px links. Dark mode through tokens only; check both themes.
15. Do not change behavior, data, routes, text content meaning, tests' selectors or accessibility (44px targets, 4.5:1 contrast, visible focus).