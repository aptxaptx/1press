---
title: Swiss style
summary: Grids, sans serif type and asymmetric layouts from 1950s Swiss posters, and the parts modern interfaces still borrow.
track: history
position: 1
principle: swiss-style
screens:
glossary: grid, sans-serif, whitespace, hierarchy
---
Open almost any well made web app and you are looking at ideas from a group of designers working in Zurich and Basel in the 1950s and 1960s. Their approach became known as Swiss style, or the International Typographic Style. It shaped corporate identity, signage, posters and, much later, the screens we use every day.

## Where it came from

After the Second World War, designers in Switzerland wanted work that was clear, neutral and honest. Decoration felt tied to propaganda and to the past. They looked for a method that could present any information, in any language, in an orderly way. Switzerland has several official languages, so neutral layouts that worked for all of them were a practical need, not only a taste.

Josef Müller-Brockmann became the best known voice of the movement. His posters for concerts at the Zurich Tonhalle used strict structure and bold geometric shapes. His book on grid systems, first published in 1981, is still read by designers. Armin Hofmann and Emil Ruder taught at the Basel school of design, and their students spread the method worldwide.

## The core ideas

**The grid.** Every Swiss layout starts with a [grid](/glossary/grid): columns, rows and margins defined before any content is placed. Text and images snap to it. The grid gives a page order and makes a set of pages feel related. It also speeds up work, because many placement decisions are made once.

**Sans serif type.** Swiss designers favoured plain [sans serif](/glossary/sans-serif) faces such as Akzidenz-Grotesk, and later Helvetica and Univers, both released in 1957. They saw these faces as neutral carriers of meaning. Type was usually set flush left with a ragged right edge, which keeps word spacing even.

**Asymmetric layouts.** Instead of centering everything, Swiss designers placed elements off center, balanced by [whitespace](/glossary/whitespace). An asymmetric layout creates movement and a clear reading path. Centered layouts tend to feel static and formal.

**Hierarchy through scale.** With one or two typefaces and little color, [hierarchy](/glossary/hierarchy) came from size, weight and position. A very large headline next to small, tight body text was common. Contrast did the work that ornament used to do.

**Objective imagery.** Photographs were preferred over illustration, because they show the subject as it is.

```do
caption: A settings page in the Swiss spirit
text: A two column grid with labels left and controls right, one sans serif family in two weights, everything flush left, and plenty of space between groups.
```

```dont
caption: Centered everything
text: Headings, paragraphs and form fields all centered on the page. Each line starts at a different point, so the eye has to search for the start of every line.
```

## What interfaces borrowed

Swiss style fits screens well, because screens are already made of pixels on a rectangle, and code loves a system. The influence is everywhere:

- CSS grid and the 12 column layouts in most frameworks are direct heirs of the Swiss grid.
- Spacing scales on a 4px or 8px base echo the idea of a modular unit that everything derives from.
- Flush left text, generous margins and strong size contrast define the clean look of many dashboards and documentation sites.
- System fonts and modern grotesques such as Inter carry on the plain sans serif tradition.
- Transit maps and wayfinding icons, which many app icon sets imitate, come from the same thinking.

## Where to be careful

Swiss style can turn cold when applied without care. A grid does not make a layout good on its own; content still needs a reason to be where it is. Pure neutrality can also leave a brand with no voice. Many teams pair a strict grid with one warm element, such as a humanist serif for headlines or a hand-drawn illustration, to keep the order while adding character.

The other risk is dogma. The Swiss designers broke their own grids when a design needed it. The grid serves the content. If a piece of content is more important, it can span more columns, or step outside them.

## Try it

Take a screen you are working on. Draw its columns. Check whether every element starts on a column edge. Move centered text to flush left. Cut the number of type sizes to four. Then compare the two versions side by side. Most of the time, the Swiss version reads faster.

```quiz
q: Why did Swiss designers usually set text flush left with a ragged right edge?
- [ ] It saved paper
- [x] It keeps word spacing even and gives every line the same starting point
- [ ] Justified type was not technically possible
why: Flush left text has a fixed start for the eye and even spacing between words, which makes it easier to read than centered or forced justified text.
```

```quiz
q: Which modern web practice comes most directly from Swiss style?
- [ ] Gradient hero backgrounds
- [ ] Skeuomorphic textures
- [x] Column grids and spacing scales built from one base unit
why: The Swiss grid and its modular unit are the ancestors of column layouts and 4px or 8px spacing scales.
```
