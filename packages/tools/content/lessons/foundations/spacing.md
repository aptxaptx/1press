---
title: Spacing
summary: Use a 4px spacing scale, group related items with less space and separate groups with more, so layout explains itself.
track: foundations
position: 5
principle: spacing
screens:
glossary: whitespace, proximity, baseline-grid, design-tokens
---
Spacing is the part of design people feel but rarely name. Two screens can use the same fonts, colors and components, and one will feel calm while the other feels cramped or loose. The difference is almost always space: how much there is, and whether it follows a pattern.

## Use a scale, not numbers

Pick a base unit and build a short scale from it. Most product teams use 4px. A practical scale is:

- 4, 8, 12, 16 for space inside components and between closely related items
- 24, 32 for space between groups
- 48, 64, 96 for space between sections of a page

Every padding, margin and gap in the product comes from this list. No 13px, no 22px. This feels strict at first, and then it saves time: instead of nudging a value until it looks right, you pick the step that matches the relationship.

Put the scale in tokens such as `--space-2` for 8px and `--space-6` for 24px. When the scale lives in code, the design and the build cannot drift apart.

## Space shows relationships

The most useful rule in spacing is simple: things that belong together sit closer together. This is the Gestalt principle of proximity, and it does more work than borders or backgrounds.

- A label sits 6 to 8px above its field and 24px below the previous field. The eye pairs each label with the right input.
- A heading sits closer to the text it introduces than to the section above it. If space above and below a heading is equal, it floats between sections.
- Items in a list share a small gap. The list as a whole has a larger gap from the next block.

When every gap on a screen is the same, nothing looks grouped, and you end up adding lines and boxes to explain structure that space could have shown. See [Gestalt](/learn/principles/gestalt) for more on grouping.

## Inside components

Padding inside a component should be balanced with its content.

- Buttons usually need more horizontal padding than vertical: 10px by 16px or 12px by 20px. Height should reach 44px for touch.
- Cards often look best with 20 to 24px padding. Tight padding, like 8px, makes cards feel crowded; very large padding makes small cards feel empty.
- Inputs need enough left padding that text does not touch the border, usually 12px.

Keep the same padding for the same kind of component everywhere. A card on the dashboard and a card in settings should feel like the same object.

## Generous, not empty

Whitespace gives important things room. It is one of the cheapest ways to make a screen look considered. Still, more is not always better. In dense tools like spreadsheets, inboxes or code editors, people want to see a lot at once, and too much space means more scrolling. Fit the density to the task: a marketing page can breathe, a data table should be compact but still clear.

A useful check: if you remove all borders and backgrounds from a screen, is the structure still clear? If yes, your spacing is doing its job.

```do
caption: Space that groups
text: A sign-up form puts 8px between each label and its input, 24px between fields, 32px before the button, and 48px between the form and the footer links. No dividers are needed.
```

```dont
caption: Even gaps everywhere
text: The same form uses 16px between every element, so labels float halfway between fields, the button looks like another field, and the designer adds lines to separate them.
```

## Vertical rhythm

When spacing and line heights share the same unit, text and blocks settle into a steady rhythm down the page. With 16px body text at a 1.5 line height, each line is 24px, which fits the 4px scale. Headings, paragraphs and gaps then stack in multiples that feel even. This is a simple version of a baseline grid. See [Grids](/learn/foundations/grids).

## A short routine

1. Choose 4px as the base and write the scale down as tokens.
2. For each screen, mark which items belong together.
3. Use small steps inside groups and larger steps between groups.
4. Give components the same padding everywhere.
5. Remove a border and see if space can do its job instead.

```quiz
q: A heading has 24px of space above it and 24px below it. What is the problem?
- [ ] 24px is not on a 4px scale
- [x] It floats between sections instead of belonging to the text it introduces
- [ ] Headings should never have space below them
why: A heading should sit closer to the content it labels. Equal space above and below breaks the grouping.
```

```quiz
q: Which spacing values fit a 4px scale?
- [ ] 6, 10, 14, 22
- [ ] 5, 10, 15, 20
- [x] 8, 12, 16, 24
why: Every value on a 4px scale is a multiple of 4. The other lists include values like 6, 10 and 15 that are not.
```
