---
title: Forms
summary: Labels that stay visible, validation at the right moment, clear errors, and progressive disclosure to keep long forms short.
track: interaction
position: 3
principle: forms
screens:
glossary: progressive-disclosure, feedback, touch-target, proximity
---
Forms are where people give a product something: an email, a card, a project name. They are also where many people give up. Good forms ask for less, explain more and forgive mistakes.

## Ask for less

Every field is a small cost. Before designing the layout, question each field. Do you need a phone number at sign-up, or only later for delivery? Can you derive the city from a postcode? Can a name be one field instead of three? Removing a field is the single best improvement most forms can get.

## Labels

Every field needs a visible label above it. Placeholders are not labels: they vanish when people start typing, they are often low contrast, and they make filled fields hard to check. Use placeholders only for an example format, such as "name@company.com".

Place the label close to its field and farther from the field above, so [proximity](/glossary/proximity) makes the pairs obvious. Labels above fields work better than labels to the left on narrow screens and are faster to scan.

Mark the minority. If most fields are required, mark the optional ones with "(optional)" rather than putting an asterisk on everything.

```do
caption: Labels that stay put
text: Show "Work email" as a label above the field, with "name@company.com" as a faint example inside it, and keep the label visible after typing.
```

```dont
caption: Placeholder as the only label
text: Put "Work email" inside the field as gray placeholder text, so the label disappears the moment someone starts typing.
```

## Inputs that fit the data

Use the input type that matches the data. On the web, type email, tel and number bring up the right mobile keyboard. Set autocomplete attributes so browsers can fill names, addresses and cards. Size each field to its expected content: a postcode field should be short, a street field long. The width itself is a hint.

Keep every field and button at least 44px tall, a comfortable [touch target](/glossary/touch-target).

## Validation timing

When you check input matters as much as what you check.

- **Do not validate while people are still typing** the first time. Showing "Invalid email" after one letter is rude.
- **Validate when they leave the field.** This catches mistakes while the field is still in mind.
- **Once a field has an error, re-check as they type**, so the error disappears the moment it is fixed.
- **Validate everything again on submit**, move focus to the first error and show a short summary at the top for long forms.

## Error messages

An error message is [feedback](/glossary/feedback) and should say what is wrong and how to fix it. Put it directly under the field, in text, not only as a red border, because color alone is not enough for everyone.

- "Enter an email address like name@company.com" beats "Invalid input".
- "Use at least 12 characters" beats "Password does not meet requirements".
- Never clear what someone typed because one field was wrong.

Accept forgiving input. Allow spaces in card numbers, accept dates in more than one format, and trim stray spaces at the ends of fields. Postel's principle applies well here: be generous in what you accept.

## Progressive disclosure

Long forms feel shorter when they reveal parts only when needed. This is [progressive disclosure](/glossary/progressive-disclosure).

- Show a company field only when someone picks "Business account".
- Put rarely used settings behind an "Advanced options" link.
- Split a long checkout into a few steps with a clear progress indicator, keeping each step focused on one topic.

Do not hide fields that most people need, and do not split a short form into steps just to look modern. Five fields on one page are faster than five steps.

## The submit button

Label the button with the action: "Create account", "Pay 24 dollars", "Send invite". Keep it enabled. A disabled submit button gives no reason why it cannot be used; an enabled one that shows the errors on press does. While submitting, show a loading state in the button and block a second press.

## A quick review

Read the form aloud as if you were filling it in. For each field ask: do we need it, is the label clear, is the input the right type and size, and what happens if it is wrong? Most form problems show up within five minutes of this exercise.

```quiz
q: When should a form first show an error for an email field that is still being typed?
- [ ] After the first letter
- [x] When the person leaves the field, and then live as they correct it
- [ ] Only after the whole form is submitted, with no inline messages
- [ ] Never; let the server reject it silently
why: Checking on blur catches mistakes while the field is fresh without nagging during typing. Once an error shows, live checks let it clear as soon as it is fixed.
```
