---
title: Typography
summary: Pick one or two typefaces, a short type scale and two weights, then set line height and line length so text is easy to read.
track: foundations
position: 3
principle: typography
screens:
glossary: type-scale, modular-scale, font-weight, leading, measure, tracking, kerning, x-height, serif, sans-serif
---
Most of an interface is text. Labels, buttons, headings, tables, error messages. Good typography is the fastest way to make a product look considered, and poor typography is the fastest way to make it look generic. The good news is that a few clear decisions cover nearly every case.

## Choose typefaces

One typeface can carry a whole product. Two is a comfortable maximum: one for headings and one for body text, or one for text and a monospace for code.

- A **sans serif** is the usual choice for body text and interface labels. It stays clear at small sizes and in dense layouts.
- A **serif** for headlines adds warmth or authority. 1press uses a soft serif for headings and a grotesque sans for body text.
- When pairing, look for contrast in style but similar proportions. Fonts with a similar x-height sit well together on the same line.

Avoid picking a font because it is the default. A deliberate choice, even a common one, shows in the details: the shape of the numbers, the width of the letters, how it looks at 14px.

## Build a type scale

A type scale is the short list of sizes you allow. A good starting point for a product is six steps: 14, 16, 20, 28, 40 and 56px. Body text is 16px. Small labels and captions are 14px. Section headings are 20 or 28px. Page titles and heroes use 40 or 56px.

Many scales are built as a modular scale: start at 16px and multiply by a ratio such as 1.25 or 1.333 for each step up. You do not need to follow the math exactly. Rounding to whole pixels, and to your spacing grid, is fine. What matters is that the steps are clearly different and that you do not add new sizes one screen at a time.

If you find yourself wanting a 15px or 18px size, stop and ask which level of the [hierarchy](/learn/foundations/visual-hierarchy) that text belongs to. The answer is almost always an existing step.

## Use two weights

Weights work like sizes: fewer is clearer. Regular (400) for body text and one heavier weight, such as 500 or 600, for headings, labels and emphasis is enough. Light weights under 400 are hard to read at small sizes and on low-quality screens. Very heavy weights at 800 or 900 can look loud in an interface.

## Set line height

Line height, also called leading, is the vertical space each line takes.

- Body text: 1.5 to 1.6 times the font size. 16px text with a 1.6 line height has 25.6px lines.
- Headings: 1.1 to 1.25. Large text with loose leading looks like separate lines rather than one heading.
- Small labels in a single line: 1.2 to 1.4, enough to keep them from touching neighbours.

## Limit line length

The measure, or line length, is how many characters fit on a line. Aim for 45 to 75 characters for paragraphs. Long lines make it hard to find the start of the next line. In CSS, `max-width: 65ch` on text blocks is a simple, reliable rule. A wide page does not mean wide paragraphs.

## Small details that add up

- Leave body text tracking at the default. Tighten large headings slightly, around -0.01em to -0.02em. Add a little tracking to small uppercase labels, if you use them at all.
- Trust the font's built-in kerning. Adjust it by hand only in logos.
- Use tabular numbers in tables and prices, so digits line up in columns.
- Use real punctuation: curly quotes, en dashes in ranges, and an ellipsis character.
- Align text left for anything longer than a line or two. Centred paragraphs are hard to read.

```do
caption: A small, clear system
text: A settings page uses 28px at weight 500 for the page title, 20px for section headings, 16px at 1.6 line height for descriptions and 14px muted text for helper copy. Paragraphs stop at 65 characters.
```

```dont
caption: Sizes picked one by one
text: The same page uses 13, 15, 17, 19, 22 and 26px, four weights from 300 to 800, a 1.2 line height on paragraphs and text that runs the full 1400px width.
```

## Check it

Print or screenshot a page and list every font size and weight you find. If the list is longer than six sizes and two or three weights, merge steps until it fits. Then read a long paragraph on a phone and on a wide monitor. If either is tiring, fix line height or line length first.

```quiz
q: What is a comfortable line length for body text?
- [ ] 20 to 35 characters
- [x] 45 to 75 characters
- [ ] As wide as the container allows
why: Lines of 45 to 75 characters let the eye move across and back without losing its place.
```

```quiz
q: A designer wants an 18px size for one card description. What should they check first?
- [ ] Whether 18px fits the 4px grid
- [ ] Whether the font has an 18px optical size
- [x] Which level of the hierarchy the text belongs to, and use that existing step
why: New sizes usually mean a missing decision about hierarchy, not a missing step in the scale.
```
