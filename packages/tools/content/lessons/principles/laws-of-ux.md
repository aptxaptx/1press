---
title: Laws of UX
summary: Fitts's, Hick's and Jakob's laws, memory limits and response time, turned into practical rules for layouts and flows.
track: principles
position: 2
principle: laws-of-ux
screens:
glossary: fitts-law, hicks-law, jakobs-law, touch-target, progressive-disclosure
---
Some ideas from psychology and human factors research have held up for decades. Designers call them the laws of UX. They are not laws like gravity; they are reliable tendencies. Each one turns into a small number of practical rules. This lesson covers the five you will use most.

## Fitts's law: size and distance

The time it takes to reach a target depends on how far away it is and how big it is. Close and large is fast. Far and small is slow and error prone.

In practice:

- Make frequent actions large. A primary button can be wider than its label needs.
- Put actions near where attention already is. A Save button belongs at the end of the form, not at the top of the page.
- Give small icons a large [touch target](/glossary/touch-target). A 20px icon can sit in a 44px tappable area.
- On phones, keep key actions within reach of the thumb, which usually means the lower half of the screen.

On desktop, the edges of the screen are special. The pointer stops at the edge, so a menu bar at the top edge behaves like a very tall target. That is one reason operating system menus live there.

## Hick's law: number of choices

The time it takes to choose grows with the number of options. It grows slowly, not in a straight line, but it grows. The effect is strongest when the options are unfamiliar and people have to read each one.

This does not mean every menu should have three items. It means you should reduce choices where you can and make the rest easy to scan:

- Remove options that almost nobody uses, or move them behind a "More" link. This is [progressive disclosure](/glossary/progressive-disclosure).
- Group long lists into labelled sections.
- Put the likely choice first, or preselect a sensible default.

A pricing page with six plans and a toggle for each feature is a common example. Most people need to compare two or three plans. The rest can live on a separate page.

```do
caption: A short list with a sensible default
text: Offer three plans side by side, mark the one most teams choose, and link to a full comparison for people who want every detail.
```

```dont
caption: Every option at once
text: Show six plans, four add-ons and a currency picker on the first screen, so people must read everything before they can choose anything.
```

## Jakob's law: familiar patterns

People spend most of their time in other products. They arrive at yours expecting the same conventions. A logo at the top left that links home, a search field with a magnifier icon, a cart at the top right and blue or underlined links all work because people learned them elsewhere.

Following conventions is not a failure of imagination. It frees attention for the parts of your product that are actually new. Break a convention only when you have a clear and large reason, and test that people still understand it.

## Memory limits

People can hold only a few things in working memory at once. The exact number is debated, but it is small. Interfaces should not ask people to remember information from one screen and type it on the next.

- Show the order summary on the payment step.
- Keep the filters visible above the results they produced.
- Prefer recognition over recall: a list of recent files is easier than asking someone to type a file name.

## Response time

Speed changes how a product feels. A response within about 400 milliseconds keeps people in flow; beyond that, attention starts to drift. This idea is often called the Doherty threshold, after research on computer response times from the early 1980s.

When the real work takes longer, respond to the action immediately anyway. Show the pressed state, insert the new item with a pending label, or show progress. See [feedback](/learn/interaction/feedback) for the timing rules in detail.

## Using the laws together

The laws often point the same way. A checkout with a large Pay button at the bottom of the summary (Fitts), one recommended shipping option (Hick), a familiar layout (Jakob), the cart total always visible (memory) and an instant pressed state (response time) is a calm checkout. When you review a screen, run through the five and note which one it breaks first.

```quiz
q: A mobile app puts its most used action as a small icon in the top left corner. Which law does this mainly break?
- [x] Fitts's law, because the target is small and far from the thumb
- [ ] Hick's law, because there are too many choices
- [ ] Jakob's law, because icons are unfamiliar
- [ ] The Doherty threshold, because the app is slow
why: Fitts's law ties speed and accuracy to target size and distance. A small target in the hardest corner to reach is slow to hit with one hand.
```
