---
title: Dieter Rams and good design
summary: Ten principles from an industrial designer, restated for screens. Less, but better.
track: history
position: 2
principle: good-design-principles
screens:
glossary: affordance, signifier, whitespace, design-system
---
Dieter Rams led design at Braun, the German electronics company, from the 1960s into the 1990s. His radios, record players, calculators and shelving systems are still studied, and some are still made. Around 1976 he asked himself whether his own work was good design, and wrote down ten principles as an answer. He summed them up in three words: less, but better.

The principles were written for physical products, but they read like a checklist for software. Below is each one, put in our own words, with what it means on a screen.

## The ten principles

**1. Good design is innovative.** New technology opens new possibilities, and design should use them. For software, that means asking what is now possible, not copying the last version of the same screen. Innovation should serve the person, not the press release.

**2. Good design makes a product useful.** A product is bought to do a job. Everything that gets in the way of that job is a cost. On a screen, the primary task should be the easiest thing to do.

**3. Good design is aesthetic.** People use products every day, and how they look affects how people feel using them. Beauty here is not ornament; it comes from care, proportion and order.

**4. Good design makes a product understandable.** The product should explain itself. Rams wanted objects whose purpose and use were clear at a glance. In interfaces, that is the job of clear [affordances](/glossary/affordance) and [signifiers](/glossary/signifier): buttons that look pressable, labels that say what will happen.

**5. Good design is unobtrusive.** Tools are not art. They should be neutral and leave room for the person using them. On a screen, the content and the user's own work should be the star, not the chrome around it.

**6. Good design is honest.** A product should not pretend to be more powerful or valuable than it is. In software, that rules out fake urgency, hidden costs and dark patterns that trick people into subscribing.

**7. Good design is long-lasting.** Avoid trends that will look dated next year. A calm interface built on solid type and spacing ages far better than one built on the visual fashion of the moment.

**8. Good design is thorough down to the last detail.** Nothing is arbitrary. Error messages, empty states, loading states and focus rings deserve the same care as the hero section. Care in the details shows respect for the person.

**9. Good design is environmentally friendly.** Rams meant materials and energy. For software, think of page weight, battery use and the time people spend waiting. A lighter page is kinder to devices and to networks.

**10. Good design is as little design as possible.** Concentrate on what matters and remove the rest. Products should not be burdened with the inessential. This is the principle that gives the list its motto.

## Less, but better

The motto is often misread as minimalism for its own sake: white space, thin type, hidden controls. That is not what Rams meant. Removing a label that people need is not less design; it is worse design. The goal is to remove what does not help, so that what remains can be better.

A practical test: for each element on a screen, ask what would break if it were removed. If nothing would, remove it. If something would, keep it and make it as good as possible.

```do
caption: A settings screen with only what people change often
text: Six common settings are shown with clear labels. Rarely used options sit under an "Advanced" section. Every control has a description of what it does.
```

```dont
caption: Minimal by hiding everything
text: All settings are behind unlabeled icons to keep the screen clean. It looks calm, but people cannot find anything without hovering over every icon.
```

## Why it still matters

Rams's work influenced many later product designers, and you can see his radios and calculators echoed in modern hardware and in app icons. But the lasting value is the list itself. It gives teams a shared way to judge work. Before shipping a screen, read the ten lines and ask whether the design meets each one. Most screens fail at least one, and the failure usually points to the next thing to fix.

A [design system](/glossary/design-system) is one way to apply principle 8 at scale: decide the details once, carefully, and let every screen inherit them.

```quiz
q: What does "less, but better" ask a designer to do?
- [ ] Use as much whitespace as possible
- [ ] Hide controls until they are needed
- [x] Remove what does not help so the remaining parts can be made better
why: The motto is about focus and quality, not emptiness. Removing something people need is not good design.
```

```quiz
q: Which practice breaks the principle that good design is honest?
- [ ] Using a plain sans serif font
- [x] A countdown timer that resets every time the page loads
- [ ] Putting rarely used settings in an advanced section
why: Fake urgency pretends something is scarcer than it is. Honest design does not manipulate people into acting.
```
