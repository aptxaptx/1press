---
title: Web conventions
summary: Links and buttons, URLs and the back button, breakpoints, native controls and hover. The habits people bring to every website.
track: platforms
position: 2
principle: web-conventions
screens:
glossary: jakobs-law, affordance, signifier, touch-target
---
People have used the web for decades. They arrive with firm expectations about how a page behaves, and they notice when a site breaks them, even if they cannot say what went wrong. [Jakob's law](/glossary/jakobs-law) puts it simply: people spend most of their time on other sites, so yours should work the same way. This lesson covers the conventions that matter most when you build for the browser.

## Links go places, buttons do things

A link takes you to a new URL. A button performs an action on the current page: save, delete, open a menu, submit a form. The two look different for a reason, and the browser treats them differently too.

Links can be opened in a new tab, copied, bookmarked and shared. Buttons cannot. When navigation is built as a button with a click handler, people lose all of that. When an action is built as a link, the back button and the browser history fill with junk entries.

The test is plain: if the result has its own address, use a link. If it changes something here, use a button. Style follows role. Links in text are underlined or clearly colored; buttons have a shape. Removing every [signifier](/glossary/signifier) for a flatter look leaves people guessing which words are clickable.

```do
caption: "View invoice" is a link to /invoices/482
text: People can open it in a new tab, share it with a colleague and come back with the back button.
```

```dont
caption: "View invoice" is a button that swaps the page content
text: The URL never changes. Refreshing loses the invoice, the back button leaves the app, and the link cannot be shared.
```

## Every view deserves a URL

If someone can reach a state worth returning to, it should have an address. That includes search results with filters, a selected tab, an open item in a list and the page number in a long table. Put that state in the path or the query string.

The back button is the most used control in any browser. It should undo navigation, not actions. Opening a detail view and pressing back should return to the list, at the same scroll position, with the same filters. Opening a small menu should not add a history entry; pressing back should not just close it while leaving people confused about where they are.

## Design for every width

Screens range from 320px phones to 2560px monitors. Pick a few breakpoints, such as 390, 768 and 1440, and check each one. Some guidance:

- Start from the smallest layout. It forces you to decide what matters.
- Set a max width on text, not only on the page, so lines stay readable on wide screens.
- Let grids reflow, from four columns to two to one, instead of shrinking cards until they are unreadable.
- Do not hide important actions on mobile. If it matters on desktop, it matters on a phone.
- Keep [touch targets](/glossary/touch-target) at 44px on every width, not only on phones. Many laptops have touch screens.

Test with real content. A layout that looks fine with a short name breaks with a long one, a translation or a user who zooms to 200 percent.

## Prefer native controls

The browser ships with a select, a date input, a checkbox, a range slider and a file picker. They are accessible, they work with the keyboard and they open the right keyboard or picker on phones. Custom versions often look nicer and work worse.

Style the native element where you can. Build a custom one only when the native control cannot do the job, such as a searchable list of hundreds of options. When you do, match the native behaviour: arrow keys, typing to jump, Escape to close, and correct roles for screen readers.

## Hover is a bonus, never a requirement

Touch screens have no hover. Keyboard users do not hover either. Anything that only appears on hover, like an edit button on a table row or a tooltip with the only explanation of an icon, is invisible to a large share of people.

Hover can add a hint or a preview. The core action must also be reachable without it. On a row, show the action at low emphasis all the time, or put it in a menu that opens on tap and on Enter.

## Respect the browser

A few small things people expect from any page:

1. Text can be selected and copied.
2. Cmd or Ctrl click opens links in a new tab.
3. Zoom works and does not break the layout.
4. Forms submit with Enter.
5. The page title in the tab says where you are.

Breaking these rarely makes a product feel special. It makes it feel broken.

```quiz
q: A "Pricing" item in the top navigation opens the pricing page. What should it be?
- [x] A link with an href to /pricing
- [ ] A button with a click handler that changes the route
- [ ] A div styled like a link
why: It navigates to a new address, so it should be a link. That keeps new tabs, sharing, history and screen reader announcements working.
```

```quiz
q: A table shows a delete icon only when you hover a row. What is the main problem?
- [ ] Icons should always have labels
- [x] Touch and keyboard users cannot reach the action
- [ ] Delete should never be in a table
why: Hover does not exist on touch screens or for keyboard users. Core actions must be visible or reachable without hover.
```
