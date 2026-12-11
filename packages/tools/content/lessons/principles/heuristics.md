---
title: Usability heuristics
summary: Ten broad rules for reviewing any interface, plus affordances and signifiers, the cues that show people what they can do.
track: principles
position: 3
principle: heuristics
screens:
glossary: affordance, signifier, feedback, jakobs-law
---
Heuristics are rules of thumb. In 1994 Jakob Nielsen published ten of them for interface design, drawn from an analysis of many usability problems. They are still the most common checklist for a quick review. They will not design a screen for you, but they will catch most of what is wrong with one.

Below, each heuristic is restated in our own words with the question to ask during a review.

## The ten heuristics

1. **Show what is happening.** Does the screen tell people the current state, such as saving, saved or failed, within a moment of each action?
2. **Speak the user's language.** Are labels written in the words people use, not in internal or technical terms?
3. **Let people leave and undo.** Is there a clear way back, a cancel, an undo or an exit from every flow?
4. **Be consistent and follow conventions.** Do the same words and styles mean the same thing everywhere, and do common patterns work as they do in other products?
5. **Prevent errors.** Does the design stop mistakes before they happen, with constraints, defaults and confirmation for destructive actions?
6. **Show, do not make people remember.** Are options, recent items and needed information visible instead of held in memory?
7. **Support speed for experienced users.** Are there shortcuts, such as keyboard commands or bulk actions, that do not get in the way of beginners?
8. **Keep it focused.** Does every element on the screen earn its place, or does extra content compete with what matters?
9. **Help people recover from errors.** Do error messages say what happened and how to fix it, in plain words?
10. **Offer help where it is needed.** Is short, searchable help available at the point of need?

You will notice overlap with other lessons. The first heuristic is about [feedback](/glossary/feedback). The fourth is close to [Jakob's law](/glossary/jakobs-law). That overlap is a sign these ideas are sound, not that the list is padded.

## Running a heuristic review

A review takes about an hour for one flow. Walk through the flow as a new user would. For every problem, write down which heuristic it breaks, where it happens and how severe it is. Rate severity on a simple scale: cosmetic, minor, major or blocking. Fix blocking and major problems first.

Two or three reviewers working separately find far more problems than one. Each person notices different things. Merge the lists afterwards.

## Affordances and signifiers

An affordance is what an object lets you do. A button can be pressed. A slider can be dragged. A text field can be typed into. The term was popularized in design by Don Norman.

On a screen, everything is pixels, so affordances are invisible by default. A signifier is the visible cue that shows an affordance exists and where. Underlined text signals a link. A raised or filled shape signals a button. Six dots on the edge of a row signal that it can be dragged. A chevron signals that a row opens something.

Two kinds of problems follow:

- **Hidden actions.** Something is clickable but does not look it. Flat text that is secretly a button, or a swipe gesture with no hint, means many people will never find the action.
- **False signals.** Something looks clickable but is not. Underlined text that is not a link, or a card with a hover shadow that does nothing, makes people click and wonder.

Minimal styles often remove signifiers to look clean. Some minimalism is good, but test that people still find the actions. Calm is not worth confusion.

```do
caption: A visible cue for every action
text: Style links the same way everywhere, give buttons a clear shape, and show a drag handle on rows that can be reordered.
```

```dont
caption: Actions hidden behind gestures
text: Make rows deletable only by swiping left, with no icon or hint, and style plain headings exactly like the links next to them.
```

## Heuristics are a starting point

A heuristic review finds problems that experts can see. It will not tell you whether people want the feature, or what real users struggle with in context. Use it early and often, because it is cheap, and pair it with watching real people use the product when you can.

```quiz
q: A settings row looks exactly like a static label, but tapping it opens a detail page. What is missing?
- [ ] An affordance, because the row cannot be tapped
- [x] A signifier, such as a chevron, that shows the row can be opened
- [ ] A larger font size
- [ ] A confirmation dialog
why: The row has the affordance, it can be tapped, but nothing on screen signals it. A signifier makes the action visible.
```

```quiz
q: A delete action removes a project with no confirmation and no undo. Which heuristic does this most directly break?
- [ ] Speak the user's language
- [ ] Support speed for experienced users
- [x] Let people leave and undo
- [ ] Offer help where it is needed
why: Destructive actions need a way back, either an undo or a clear confirmation. Without one, a single slip loses work.
```
