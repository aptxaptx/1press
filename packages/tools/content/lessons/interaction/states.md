---
title: Interface states
summary: Every component and screen has more than one state. Design default, hover, focus, pressed, disabled, loading, empty, error and success on purpose.
track: interaction
position: 1
principle: states
screens:
glossary: empty-state, loading-state, skeleton, focus-ring, component
---
A design file usually shows each screen once, full of perfect data. Real products spend much of their time in other states: loading, empty, failed, half filled. When those states are not designed, they are left to chance, and chance looks broken.

This lesson covers two kinds of states. Component states describe a single control, such as a button. Screen states describe a whole view, such as a list of projects.

## Component states

Every interactive [component](/glossary/component) needs a set of states. For a button:

- **Default.** How it looks at rest.
- **Hover.** A small change, often a slightly darker fill, that confirms the pointer is over it. Hover does not exist on touch screens, so never put information only in hover.
- **Focus.** A clear [focus ring](/glossary/focus-ring) for keyboard users. Use the accent color and keep it visible against every background.
- **Pressed.** A brief change while the pointer or finger is down. It confirms the press before anything else happens.
- **Disabled.** Lower contrast and no pointer cursor. Explain why it is disabled nearby, or better, keep it enabled and show a message when pressed.
- **Loading.** A spinner or a progress label inside the button, with the width kept the same so the layout does not jump.

Inputs add a few more: filled, invalid and read only. A good component library shows every state of every component side by side, so gaps are easy to spot.

```do
caption: Keep the button size steady while loading
text: When Save is pressed, replace the label with a small spinner and the word Saving, keep the button width fixed, and block a second press.
```

```dont
caption: Let the layout jump
text: Swap the button for a larger spinner that pushes the content below it down, then swap it back when the request finishes.
```

## Screen states

Every screen that shows data has at least five states. Designers sometimes call this the state stack.

1. **Loading.** Data is on its way.
2. **Empty.** The request worked, but there is nothing to show.
3. **Partial.** There is some data, perhaps one item, which can look odd in a layout designed for twenty.
4. **Error.** Something failed.
5. **Ideal.** The full, happy case that design files usually show.

### Loading

For waits under a second or two, a [skeleton](/glossary/skeleton) that matches the real layout feels faster than a spinner, and it prevents layout shift. For longer waits, show progress and, if possible, keep the rest of the page usable. Do not show a skeleton for a request that usually finishes in 100 ms; the flash is more distracting than a short blank.

### Empty

An [empty state](/glossary/empty-state) is often the first screen a new user sees. Treat it as onboarding. Say what will appear here, why it is useful and how to start, with one clear action. "No projects yet. Create your first project to start collecting screens" with a single button is better than a gray "No data".

Distinguish first-use empty from a search with no results. The second needs a different message: show the query, suggest a broader search and offer to clear filters.

### Error

Say what happened in plain words, say whether the person's data is safe, and offer a next step, such as Try again. Keep any content that did load. A whole-page error for one failed widget punishes people for a small problem.

### Success

Not every success needs a message. Often the result itself is the confirmation: the new item appears in the list. When the result is not visible, such as a sent email, confirm briefly. See [feedback](/learn/interaction/feedback).

## A simple checklist

Before you call a screen done, list its states and check each one:

- Have I designed loading, empty, partial, error and ideal?
- Does every interactive element have hover, focus, pressed and disabled styles?
- Does anything shift size between states?
- Is every message written in plain words with one next step?

Teams that check states early ship screens that feel finished. Teams that skip them ship screens that feel fine in demos and fragile in use.

```quiz
q: A new user opens an empty project list. Which response is best?
- [ ] A gray "No data" label in the middle of the page
- [ ] A loading spinner that keeps spinning
- [x] A short line about what projects are for and one button to create the first project
- [ ] A modal that lists every feature of the product
why: An empty state is a chance to explain and to offer one clear first step. It should guide, not just report that nothing is there.
```
