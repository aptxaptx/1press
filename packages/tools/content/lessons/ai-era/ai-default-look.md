---
title: The AI default look
summary: Why so many AI-built screens look the same, how to spot the signs, and what to do instead.
track: ai-era
position: 1
principle: ai-default-look
screens:
glossary: accent-color, type-scale, hierarchy, design-tokens
---
Ask an AI tool to build a landing page with no further direction and you will often get the same page. Different products, same look. It is not a style anyone chose. It is the average of millions of pages in the training data, plus the defaults of popular component libraries. People have learned to recognise it, and when they do, they assume the product was made quickly and with little care.

This lesson names the common signs and gives a fix for each.

## The signs

**A violet to blue gradient.** It shows up in hero backgrounds, headline text and buttons. One gradient is not a crime, but this exact one is so common that it now reads as a template.

**Small uppercase labels above every heading.** A tiny, tracked, colored label sits over each section title, often saying something like "Features" or "New". When every section has one, they stop carrying any meaning.

**Emoji or generic icons as decoration.** A row of three feature cards, each with an emoji or a stock icon in a tinted circle. The icon repeats what the heading says and adds nothing.

**Vague copy.** Headlines that promise to transform how you work, or say a product is reimagined for the modern team, without saying what it does. Words that could apply to any product apply to none.

**Centered everything.** Every heading, paragraph and button sits on the center line. The page has no grid and no tension; each section looks like the one before.

**Cards with shadows on cards.** Every group of content is boxed in a rounded card with a soft drop shadow, often nested inside another card. The page turns into a stack of floating rectangles.

**Many sizes and weights.** Text in seven sizes and five weights, chosen one element at a time, so there is no clear [type scale](/glossary/type-scale) and no clear [hierarchy](/glossary/hierarchy).

## Why it happens

AI models predict likely output. Without constraints, the most likely page is the most common one. Component libraries add their own defaults: the same radius, the same shadow, the same gray. If you do not give the model a design system, it uses the average of all of them.

The fix is not to avoid AI. It is to give it decisions to follow.

## What to do instead

1. **Pick tokens first.** Choose one [accent color](/glossary/accent-color), a neutral ramp, a type scale of four to six sizes, two weights and a spacing unit. Write them as [design tokens](/glossary/design-tokens) and tell the AI to use only those.
2. **Write real copy.** Say what the product does, for whom, in one plain sentence. "Send an invoice in two minutes" beats any promise about the future of work.
3. **Use a grid.** Align text flush left to a column grid. Center only when there is a reason, like a short sign-in form.
4. **Let content carry the page.** Show the actual product: a screenshot, a real table, a working demo. Remove icons that only repeat the heading.
5. **Box less.** Separate groups with space first, a thin line second, a card last. Use shadows only on things that float, such as menus and dialogs.
6. **Borrow taste on purpose.** Start from a pattern or system you admire and tell the AI to follow it, with credit. On 1press, that is what Copy prompt and the MCP are for.

```do
caption: A hero with one claim and the product
text: Flush left headline in a calm serif, one sentence that says what the product does, one violet button, and a real screenshot of the app on the right.
```

```dont
caption: A hero assembled from defaults
text: A centered gradient headline, a small uppercase label above it, a gray subhead with a vague promise, two buttons of equal weight and three icon cards below.
```

## A quick audit

Before you ship an AI-built screen, scan it for the signs above. Count the type sizes. Count the colors outside the neutral ramp. Read each headline and ask whether it could appear on a competitor's site unchanged. If it could, rewrite it. The 1press taste checker automates many of these checks, but the habit of looking is what matters.

The goal is not to look different for the sake of it. It is to look like someone made decisions.

```quiz
q: What is the most reliable way to stop an AI tool from producing the default look?
- [ ] Ask it to be more creative
- [x] Give it a design system with fixed tokens and rules to follow
- [ ] Add more sections to the page
why: Without constraints the model falls back to the most common output. Tokens and rules replace the average with your decisions.
```

```quiz
q: Which headline avoids the vague copy problem?
- [ ] The future of teamwork starts here
- [ ] Work smarter, not harder
- [x] Book a meeting room in two taps
why: It says what the product does and how fast. The other two could describe almost any product.
```
