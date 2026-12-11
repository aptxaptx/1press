---
title: Color
summary: Build a neutral ramp first, add one accent and a few semantic colors, and name them by role so light and dark themes stay consistent.
track: foundations
position: 4
principle: color
screens:
glossary: color-ramp, neutral, accent-color, semantic-color, contrast-ratio, design-tokens
---
Color is the most visible design decision, and the easiest to overdo. Strong interfaces tend to use very little of it. Most of the screen is neutral, one accent marks what matters, and a few semantic colors explain what happened. This lesson covers how to build that system and keep it working in light and dark themes.

## Start with neutrals

Neutrals are the grays, off-whites and near-blacks used for canvas, surfaces, borders and text. They cover most of any product screen, so they matter more than the brand color.

Build a neutral ramp of about ten steps, from almost white to almost black. Pure grays can look cold and lifeless. A slight tint toward your brand hue makes the whole interface feel related. 1press uses a soft lavender white canvas and a deep navy for text, both tinted toward its violet accent.

From the ramp, pick roles:

- Canvas: the page background.
- Surface: cards and panels on top of the canvas.
- Line: borders and dividers.
- Ink: primary text.
- Muted: secondary text, which still needs to pass contrast.

## Add one accent

The accent color marks primary actions, links, focus rings and selected states. It works because it is rare. If the accent also colors headings, icons, borders and illustrations, it stops pointing at anything.

One accent is enough for most products. Give it a full ramp too, so you have a soft tint for selected rows and highlights, a main step for buttons and a darker step for hover and pressed states.

## Semantic colors

Success, warning and danger tell people what happened. Keep them separate from the accent so an error never looks like a link and a link never looks like an error. Name them by role, not by hue: `color-danger`, not `red-500`. That way a change in palette does not break meaning.

Never use color as the only signal. Pair a red border with an error message, and a green badge with the word Active. About 1 in 12 men has some form of color blindness, and many screens are viewed in bright light.

## Build ramps that are even

Ramps built by mixing a color with white and black in RGB often jump: some steps look almost the same, others far apart. Building ramps in a perceptual color space such as OKLCH keeps lightness steps even, so step 300 to 400 feels the same as 600 to 700. The 1press color palette tool works this way.

## Check contrast

Text needs a contrast ratio of at least 4.5:1 against its background, and large text and interface parts at least 3:1. Check every pair you actually use, including muted text on surfaces, white text on the accent, and placeholder text, which is often too faint. Hue does not change the ratio; only lightness does. See [Accessibility](/learn/platforms/accessibility).

## Dark themes are not inverted

A dark theme is a second set of role values, not the light theme flipped.

- Use a dark tinted canvas, such as #14132a, rather than pure black, which makes bright text glow and smear.
- Show depth with lighter surfaces, not shadows. A card is lighter than the canvas behind it.
- Lift the accent. A violet that works at #5b45e0 on white is too dark on navy; a lighter step such as #8f7dff reads better.
- Reduce saturation of large colored areas. Bright fills feel louder on dark backgrounds.

Because components use role tokens like `--accent` and `--surface`, switching theme only changes the values. No component needs to know which theme is active.

```do
caption: Color with a job
text: A project list uses neutrals for everything except one violet New project button, a violet focus ring and a small red dot with the word Overdue on late items.
```

```dont
caption: Color as decoration
text: The same list gives each project a different bright background, uses violet for headings, blue for links and green for buttons, and marks overdue items with red color alone.
```

## A short routine

1. Build a tinted neutral ramp and assign canvas, surface, line, ink and muted.
2. Choose one accent and build its ramp.
3. Add success, warning and danger, named by role.
4. Define the same roles for dark, tuned rather than inverted.
5. Check contrast for every text pair in both themes.
6. Store it all as design tokens.

```quiz
q: Why should semantic tokens be named by role, like color-danger, rather than by hue, like red-500?
- [x] So meaning stays correct even if the palette changes
- [ ] Because hue names are not valid CSS
- [ ] Because role names improve contrast
why: Role names describe what a color means. The hue behind a role can change without any component code changing.
```

```quiz
q: What is the best way to make a card stand out from the canvas in a dark theme?
- [ ] Add a larger, darker shadow
- [ ] Use pure black for the canvas
- [x] Make the card surface slightly lighter than the canvas
why: Shadows barely show on dark backgrounds. Lighter surfaces read as closer, which shows depth clearly.
```
