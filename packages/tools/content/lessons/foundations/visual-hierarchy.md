---
title: Visual hierarchy
summary: Decide what people see first, second and last, and use size, weight, color and space to make that order obvious.
track: foundations
position: 1
principle: visual-hierarchy
screens:
glossary: hierarchy, contrast, focal-point, accent-color
---
Every screen is read in an order. People do not read a settings page or a pricing table from top left to bottom right, word by word. They glance, find something that stands out, and decide where to look next. Visual hierarchy is the design of that order.

If you do not choose the order, the screen chooses it for you. Usually that means the loudest color or the biggest image wins, even when it is not the most important thing.

## Start with a ranking

Before you touch size or color, write down the parts of the screen in order of importance. For a checkout page it might be:

1. The total and the Pay button
2. The payment details form
3. The order summary
4. Help links and legal text

This list is the design. Everything that follows is a way to make the screen look like the list. If two items share first place, the screen will feel noisy, because the eye has no clear place to land. Pick one. That item is the focal point.

## The tools of hierarchy

You only have a few tools, and each works by contrast with what is around it.

- **Size.** Bigger things are seen first. A 28px heading over 16px body text is a clear step. A 17px heading over 16px text is not.
- **Weight.** A 600 weight next to 400 reads as more important. Two weights are usually enough.
- **Color.** Dark ink on a light canvas is strong. Muted gray text steps back. A single accent color, used only for the main action, pulls the eye straight to it.
- **Position.** Things near the top and the left (in left-to-right languages) are seen earlier. Things inside the reading path beat things in the margins.
- **Space.** An element with room around it looks more important than one packed into a row of neighbours.

The key word is contrast. A heading is not important because it is large. It is important because it is larger than everything near it. If every label is bold, bold means nothing.

## Fewer levels, clearer steps

A common mistake is to create many levels that are almost the same. Five gray tones, four font sizes within a few pixels of each other, three shades of blue for links. The eye cannot tell them apart, so the screen reads as flat.

Aim for three clear levels on most screens:

1. **Primary:** the one thing this screen is for. The main heading or the main action.
2. **Secondary:** the content people work with. Body text, form fields, list items.
3. **Tertiary:** support. Captions, timestamps, helper text, footers.

Make each step obvious. If you squint at the screen and the levels blur together, the steps are too small.

## De-emphasize instead of emphasize

When something needs to stand out, the first instinct is to make it bigger, bolder or brighter. Often the better move is to make everything else quieter. Turn secondary buttons into plain text buttons. Move metadata to a muted color. Shrink the footer. The important thing then stands out without shouting, and the screen stays calm.

This is also how you keep one primary action per screen. A dialog with a filled Save button and a filled Cancel button has two focal points. Make Cancel a quiet secondary button and Save leads.

```do
caption: One focal point
text: A pricing card shows the plan price at 40px in ink, the plan name at 20px, features at 16px in muted text, and one filled violet button. Your eye goes price, button, features.
```

```dont
caption: Everything shouts
text: The same card uses bold for every line, three colored badges, a gradient heading and two filled buttons of the same size. Nothing leads, so people read it all or leave.
```

## Check your hierarchy

Three quick tests work on any screen.

- **The squint test.** Blur your eyes or the screenshot. The shapes that still stand out should match the top of your ranking.
- **The five second test.** Show the screen to someone for five seconds, then ask what it was for and what they would click. If they name the wrong thing, the hierarchy is wrong.
- **The grayscale test.** Remove color. If the order falls apart, you were relying on color alone. Size, weight and space should carry most of the work, with color as a final push.

Products that feel calm, like Linear or Stripe's dashboard, pass these tests on almost every screen. Their headings are clearly larger, their secondary text is clearly quieter, and their accent color appears in very few places.

## Hierarchy across a page

Hierarchy is not only inside a card. A whole page has one as well. The page title outranks section headings, which outrank card titles, which outrank body text. Keep those levels consistent across the product, so a section heading on one page looks like a section heading everywhere. A fixed [type scale](/learn/foundations/typography) and a short list of text colors make this easy to hold.

```quiz
q: A form has a filled Submit button and a filled Reset button of the same size and color. What is the best fix?
- [ ] Make Submit larger and keep both filled
- [x] Keep Submit filled and turn Reset into a quiet text button
- [ ] Give Reset a different bright color so both are easy to find
why: One primary action per screen. Making the secondary action quieter lets the main one lead without adding more noise.
```

```quiz
q: Why does a 17px heading above 16px body text fail as hierarchy?
- [ ] Headings must always be bold
- [ ] 17px is not on any type scale
- [x] The difference is too small for the eye to notice, so both read as one level
why: Hierarchy works through contrast. Steps between levels need to be large enough to see at a glance.
```
