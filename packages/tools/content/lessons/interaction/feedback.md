---
title: Feedback
summary: How fast an interface should respond, and when to use pressed states, inline results, toasts, modals and undo.
track: interaction
position: 2
principle: feedback
screens:
glossary: feedback, toast, modal, loading-state
---
Every action deserves a response. When someone presses a button and nothing changes, they wonder whether it worked, press again, and sometimes do the action twice. Feedback is the interface saying "I heard you" and then "here is what happened".

## Three time limits

Research on response times, going back to the 1960s and popularized for the web by Jakob Nielsen, gives three useful limits.

- **About 100 ms.** Responses inside this window feel instant. Pressed states, toggles, typing and hover changes must land here.
- **About 1 second.** People notice the delay but stay focused on the task. Page changes and saves should finish within a second when possible. No spinner is needed, but a subtle sign of progress helps.
- **About 10 seconds.** Beyond this, attention wanders. Long tasks need a progress indicator, an estimate if you can give one, and ideally a way to keep working or leave and come back.

These are not exact thresholds, but they are a good guide for deciding what kind of feedback a step needs.

## Respond first, finish later

The response does not have to wait for the work. When someone sends a message, show it in the thread right away with a small pending mark, then confirm it when the server replies. When someone likes a post, fill the icon at once. This is called optimistic UI. It makes products feel fast even on slow networks.

Optimistic UI needs an honest failure path. If the request fails, mark the item clearly and offer to retry. Never silently drop it.

## Choosing the right kind of feedback

Feedback comes in several forms. Pick the lightest one that does the job.

1. **Change the thing itself.** A checkbox fills, a row moves, a new card appears. This is the best feedback because it shows the result where people are already looking.
2. **Inline message.** A short line next to the control, such as "Saved" beside a settings field, or an error under an input.
3. **[Toast](/glossary/toast).** A brief message at the edge of the screen for actions whose result is not visible, such as "Link copied". Toasts disappear, so they must never carry an error that needs action.
4. **Banner.** A persistent message at the top of a page for states that last, such as "You are offline".
5. **[Modal](/glossary/modal).** A blocking window. Use it only when a decision must happen before anything else, such as confirming a permanent deletion.

```do
caption: Feedback where the eye already is
text: After someone renames a file, update the name in place and show a quiet check mark beside it for a second.
```

```dont
caption: A modal for every result
text: Open a dialog that says "Success! Your file has been renamed" with an OK button that must be clicked before work can continue.
```

## Undo beats confirm

Confirmation dialogs are often ignored. People learn to click Yes without reading, so the dialog adds friction and still fails to prevent mistakes. For most actions that can be reversed, a better pattern is to do the action at once and offer Undo in a toast for a few seconds.

Archive, move, mark as read and remove from list all suit undo. Keep confirmation for actions that truly cannot be reversed, like deleting an account, and make the dialog specific: name the thing being deleted and use a button labelled with the action, such as "Delete project", not "OK".

## Writing feedback

Short and specific wins. "Saved" is better than "Your changes have been saved successfully". An error should say what went wrong and how to fix it: "Card declined. Try another card or contact your bank." Avoid blame and avoid jokes in errors; people are often frustrated when they read them.

## Feedback for everyone

Visual feedback is not enough on its own. Screen reader users need status messages announced, which on the web means an ARIA live region for toasts and inline updates. Do not use color alone to show success or failure; pair it with text or an icon. See [accessibility](/learn/platforms/accessibility).

```quiz
q: A request to save settings usually takes 3 seconds. What is the best feedback?
- [ ] Nothing, because 3 seconds is short
- [x] An immediate pressed and saving state on the button, then a short "Saved" when it finishes
- [ ] A full screen spinner that blocks the page
- [ ] A modal that appears when the save is done
why: The press must be acknowledged within about 100 ms, and a wait of a few seconds needs a visible saving state. A light confirmation at the end closes the loop without blocking work.
```

```quiz
q: When is a confirmation dialog better than an undo toast?
- [ ] When archiving an email
- [ ] When moving a file to another folder
- [x] When permanently deleting an account
- [ ] When marking a task as done
why: Undo works for actions that can be reversed. A permanent, high-cost action needs a specific confirmation before it happens.
```
