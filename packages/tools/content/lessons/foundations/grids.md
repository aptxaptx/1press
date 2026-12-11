---
title: Grids
summary: Columns, gutters and a spacing unit give a layout shared edges, so screens look ordered and are faster to build.
track: foundations
position: 2
principle: grids
screens:
glossary: grid, gutter, baseline-grid, whitespace
---
A grid is a set of invisible lines that elements line up to. You rarely notice a good grid. You notice its absence: cards that are almost the same width, text that starts a few pixels to the right of the image above it, gaps that change from section to section. Each one is small. Together they make a screen feel careless.

## What a grid is made of

A layout grid has three parts.

- **Columns.** The vertical bands content sits in. Web layouts often use 12 columns on desktop, 8 on tablets and 4 on phones. Twelve divides cleanly into halves, thirds, quarters and sixths.
- **Gutters.** The fixed gaps between columns, such as 16px on phones and 24px on desktop. Gutters keep neighbouring content from touching.
- **Margins.** The space between the outer columns and the edge of the screen. On phones, 16px or 20px is common. On large screens, a max width does the job instead, such as 1240px centred.

Elements can span any number of columns, but their edges should land on column edges. A card that spans 4 of 12 columns sits next to another 4-column card with exactly one gutter between them. No guessing.

## Why it helps

A grid reduces the number of decisions. Instead of asking "how wide should this be?" you ask "how many columns?" That is a much smaller question, and the answer looks consistent with everything else.

It also creates alignment. When the left edge of a heading, a paragraph and an image all sit on the same line, the eye follows that line down the page. Strong vertical edges are one of the main differences between a layout that feels designed and one that feels assembled.

Finally, a grid makes responsive design simpler. A 12-column layout with three 4-column cards becomes a 4-column layout with three full-width cards on a phone. The structure stays the same; only the spans change.

## Vertical rhythm

Columns handle horizontal order. For vertical order, use a spacing unit. Most product teams use 4px or 8px, and every gap, padding and line height is a multiple of it: 8, 12, 16, 24, 32, 48. This is a light version of a baseline grid, where text in neighbouring columns shares the same horizontal lines.

You do not need to snap every baseline exactly. On the web, that fight is rarely worth it. What matters is that the spacing values come from a short list, so the rhythm repeats. Read more in [Spacing](/learn/foundations/spacing).

```do
caption: Shared edges
text: A dashboard places a 12-column grid inside a 1240px container with 24px gutters. Stat cards span 3 columns each, the chart spans 8 and the activity list spans 4. Every edge lines up with something above or below it.
```

```dont
caption: Eyeballed widths
text: The same dashboard sets cards to 290px, 302px and 287px wide with gaps of 18px, 20px and 25px. Each looks fine alone. Side by side, the ragged edges make the page feel unsteady.
```

## Breaking the grid on purpose

A grid is a tool, not a rule you can never break. Some of the best layouts let one element cross the grid: a full-bleed image, a pull quote that hangs into the margin, a hero that ignores columns entirely. These work because everything else is aligned. The break reads as a choice. If nothing is aligned, nothing can stand out by breaking alignment.

Library grids on 1press break the page container on purpose. Screenshots run edge to edge so the work gets as much room as possible, while text above them stays on the 1240px grid.

## Building grids in CSS

CSS Grid makes this direct. A container with `grid-template-columns: repeat(12, 1fr)` and `gap: 24px` gives you the columns and gutters. Children set `grid-column: span 4`. Media queries change the column count and spans. For simple card lists, `repeat(auto-fill, minmax(280px, 1fr))` creates as many equal columns as fit, which is often all a library or gallery needs.

Keep the numbers in tokens. If the gutter is a variable, changing it in one place changes every grid in the product.

## A simple routine

1. Set a max width and side margins.
2. Choose a column count for each breakpoint.
3. Fix one gutter width per breakpoint.
4. Choose a spacing unit, 4px or 8px, and use only its multiples.
5. Turn on a grid overlay while you design, and check every edge.

```quiz
q: Why do many web layouts use 12 columns?
- [ ] Browsers render 12 columns faster
- [x] Twelve divides evenly into halves, thirds, quarters and sixths
- [ ] Accessibility guidelines require it
why: Twelve has many even divisors, so common layouts like 2, 3, 4 and 6 equal parts all land on column edges.
```

```quiz
q: When does breaking the grid work well?
- [ ] When most elements already ignore the grid
- [ ] Whenever a section feels empty
- [x] When everything else is aligned, so the one break reads as a choice
why: A break only stands out against a background of order. Without alignment elsewhere, it looks like a mistake.
```
