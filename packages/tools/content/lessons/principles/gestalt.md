---
title: Gestalt principles
summary: How people group what they see, and how to use proximity, similarity and common region to show structure without extra lines.
track: principles
position: 1
principle: gestalt
screens:
glossary: gestalt-principles, proximity, similarity, whitespace
---
People do not read a screen element by element. They see groups first, then the parts inside each group. The Gestalt principles describe how that grouping happens. They come from psychologists in Germany in the early twentieth century, and they still explain why some layouts feel organized and others feel like a pile of parts.

You do not need to memorize every principle. Four do most of the work in interfaces: proximity, similarity, common region and continuity. Learn to see them, and you will fix many layouts by moving things rather than adding things.

## Proximity

Things that sit close together look like they belong together. This is the strongest and cheapest grouping tool you have. It costs no ink, no color and no borders.

The most common mistake is even spacing everywhere. When every gap on a form is 16px, the label of one field sits as close to the field above as to its own input. The eye cannot tell which label goes with which box. The fix is simple: tighten the space inside a group and widen the space between groups.

- A label sits 4 to 8px above its field.
- Fields sit 16 to 24px apart.
- Sections sit 32 to 48px apart.

That three step rhythm is enough to make a long settings page readable. See [spacing](/learn/foundations/spacing) for how to build these steps on a 4px grid.

```do
caption: Spacing that shows the groups
text: Put each label 6px above its field and leave 24px between fields, so every label clearly belongs to the input below it.
```

```dont
caption: Even spacing everywhere
text: Use the same 16px gap between every label and every field, so labels float between two inputs and people have to guess.
```

## Similarity

Things that look alike are seen as the same kind of thing. If every link is violet and underlined, people learn that rule in seconds and apply it everywhere. If one link is violet, another is bold black and a third is a gray button, they have to learn three rules.

Similarity works in both directions. A consistent style tells people that items share a role. A different style tells them an item is different. That is useful, but only when it is true. A card that is styled differently from its neighbours should be different in meaning, such as a featured plan or a warning. If it is only different because someone liked a new shadow, it sends a false signal.

Similarity can come from color, shape, size, weight or icon style. Pick one or two of these to carry meaning and keep the others steady.

## Common region

Things inside the same boundary are seen as a group, even if they are far apart. A card, a panel with a background tint or a bordered box all create a common region.

This is powerful, which is why it is overused. When every group gets a card, and every card sits inside a panel, the screen turns into boxes within boxes. Each border adds a line the eye has to process. Before you add a container, try proximity first. Add a region only when space alone cannot do the job, for example in a dense dashboard where unrelated widgets sit side by side.

## Continuity and closure

The eye follows lines and smooth paths. Items placed along a straight line, such as a row of tabs or a left aligned column of headings, read as a sequence. Breaking alignment breaks that sequence, which is why a single heading indented by a few pixels looks like a mistake.

Closure is the habit of completing shapes that are not fully drawn. A carousel that shows half of the next card tells people there is more to scroll. A progress ring with a gap reads as a ring that is partly full. You can use closure to hint at content without spelling it out.

## Putting it together

Take a pricing page with three plans. Proximity keeps each plan's price, features and button together. Similarity makes the three plans look like peers, with the same type sizes and the same button style. Common region, a soft card for each plan, separates them on a wide screen. One plan breaks similarity on purpose with an accent border, because it is the recommended one. Each principle does one clear job, and none of them fights the others.

When a layout feels messy, ask three questions. What should be grouped? Is the space inside each group smaller than the space between groups? Does anything look different without being different? The answers usually point to the fix.

```quiz
q: A form uses a 16px gap between every label and every field. What is the simplest fix that makes the grouping clear?
- [ ] Draw a border around each label and field pair
- [x] Reduce the gap between each label and its field, and increase the gap between fields
- [ ] Make every label bold
- [ ] Give each field a different background color
why: Proximity groups things for free. Tightening space inside each pair and widening the space between pairs shows the structure without adding lines or color.
```

```quiz
q: One card in a grid has a different shadow and border from the rest, but its content is the same kind as the others. What does this signal to people?
- [ ] Nothing, because people ignore small style changes
- [ ] That the grid is responsive
- [x] That this card is different in meaning, which is false
- [ ] That the card is loading
why: Similarity says things that look alike are alike, and things that look different are different. A style change without a change in meaning sends a false signal.
```
