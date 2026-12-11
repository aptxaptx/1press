---
title: Accessibility
summary: Contrast, target size, focus, keyboard use, semantics and motion. The checks that let everyone use what you build.
track: platforms
position: 1
principle: accessibility
screens:
glossary: wcag, contrast-ratio, touch-target, focus-ring
---
Accessibility is not a separate feature. It is part of whether a screen works. About one in six people lives with some disability, and everyone has bad days: a cracked phone in bright sun, a broken trackpad, a sling on one arm. A screen that passes the checks below works better for all of them.

The common target is [WCAG](/glossary/wcag) level AA. You do not need to read the whole standard to meet most of it. Six habits cover a large share of real problems.

## 1. Text contrast

Body text needs a [contrast ratio](/glossary/contrast-ratio) of at least 4.5:1 against its background. Large text, 24px and up or 19px and up in bold, needs 3:1. Icons and the borders of inputs need 3:1 as well, because people have to see where a field is before they can fill it.

The usual failure is secondary text. Designers lighten captions, timestamps and placeholders until they look quiet, and they drop to 2:1 or worse. Quiet does not have to mean faint. A muted ink like a dark gray-violet can read as secondary and still pass. Check both themes; a color that passes on white often fails on a dark surface.

## 2. Target size

Every tap or click [target](/glossary/touch-target) should be at least 44 by 44 pixels. The drawn icon can be 20px; the padding around it makes up the rest. Small targets cause missed taps, and missed taps on destructive actions cause real damage. Leave at least 8px between neighbouring targets so a thumb does not hit two at once.

```do
caption: A 20px trash icon inside a 44px button
text: The icon stays small and neat. Padding gives the target its full size, and the hover and focus states fill the whole 44px area so people can see what they will hit.
```

```dont
caption: A bare 16px icon as the only target
text: The icon has no padding and sits 4px from the edit icon next to it. On a phone, people delete when they meant to edit.
```

## 3. Visible focus

Keyboard users move with Tab and see where they are through the [focus ring](/glossary/focus-ring). Removing the outline with `outline: none` and adding nothing back makes a site unusable for them. Use `:focus-visible` so the ring shows for keyboard use and stays out of the way for mouse clicks. Make it at least 2px, in a color with 3:1 contrast against the surrounding area. On 1press the ring uses the accent color.

## 4. Keyboard use

Unplug the mouse and try the main flow. Every action should be reachable with Tab, Shift+Tab, Enter, Space, the arrow keys and Escape. Focus should move in reading order. When a dialog opens, focus moves into it and stays there; when it closes, focus returns to the button that opened it. Menus close with Escape. Nothing should trap focus with no way out.

## 5. Semantics

Screen readers announce what an element is, not what it looks like. A `div` with a click handler looks like a button and is announced as nothing. Use the real element:

- `button` for actions, `a` with an `href` for navigation.
- `label` tied to each input, not a placeholder standing in for one.
- One `h1` per page, then headings in order without skipping levels.
- Text alternatives for images that carry meaning; empty `alt` for decoration.
- Landmarks such as `nav`, `main` and `footer` so people can jump between regions.

Native elements bring keyboard support, focus and announcements for free. Rebuilding them from `div`s means rebuilding all of that by hand, and it is rarely done fully.

## 6. Motion

Some people get dizzy or sick from large movement on screen. Respect the `prefers-reduced-motion` setting: replace slides, parallax and zooms with simple fades or no animation at all. Never flash content more than three times a second. Keep motion short, in the range of 150 to 250 ms, and tied to a real change, so it informs rather than decorates.

## Color is never the only signal

An error shown only by a red border is invisible to people who cannot tell red from gray. Pair color with text or an icon: a red border plus "Enter a valid email" under the field. The same goes for charts, status dots and required fields.

## How to check

Automated tools like axe catch roughly a third of issues: missing labels, low contrast, wrong roles. The rest needs a person. A short routine before shipping a screen:

1. Run an automated check and fix every serious issue.
2. Tab through the page and watch the focus ring.
3. Zoom to 200 percent and see if anything overlaps or gets cut off.
4. Turn on reduced motion and a screen reader for one key flow.

```quiz
q: Gray helper text on white measures 2.8:1. What should you do?
- [ ] Nothing, helper text is secondary so it can be faint
- [x] Darken it until it reaches at least 4.5:1
- [ ] Make it bold and keep the color
why: Body-size text needs 4.5:1 under WCAG AA no matter how important it is. A darker muted color can still look secondary.
```

```quiz
q: A modal closes. Where should keyboard focus go?
- [ ] To the top of the page
- [ ] Nowhere, focus can be cleared
- [x] Back to the element that opened the modal
why: Returning focus to the trigger keeps keyboard and screen reader users where they were, so they do not have to find their place again.
```
