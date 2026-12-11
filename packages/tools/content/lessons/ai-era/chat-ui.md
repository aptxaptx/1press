---
title: Chat interfaces
summary: Streaming, message layout, the input, stop and retry, sources and tool calls. How to design a chat that people can trust.
track: ai-era
position: 2
principle: chat-ui
screens:
glossary: feedback, empty-state, loading-state, affordance
---
Chat became the default interface for AI products almost overnight. It looks simple: a list of messages and a box to type in. But a good chat interface solves hard problems. Answers arrive slowly, can be wrong, can be long, and sometimes involve the assistant doing work in the background. The design has to make all of that clear without getting in the way of reading.

## Message layout

Most chat products do not style both sides the same. The person's messages are short and sit in a compact bubble, often aligned right. The assistant's replies are long and read like a document, so they work best as plain text at full column width, without a bubble.

- Keep the reading column at about 65 to 75 characters wide, even on large screens.
- Give replies real typography: headings, lists, code blocks with a copy button and tables when they help.
- Use space, not heavy borders, to separate turns.
- Show who is speaking only where it adds clarity, such as an avatar on the first message of a turn.

## Streaming

Large models take seconds to finish a reply. Streaming the text as it is generated turns a long wait into visible progress. It is the most important piece of [feedback](/glossary/feedback) in a chat interface.

A few rules make streaming feel calm. Show a small indicator within 100 ms of sending, before the first words arrive. Do not auto-scroll if the person has scrolled up to read something; show a "jump to latest" button instead. Avoid layout jumps when code blocks or tables finish rendering. When the reply is complete, the indicator should disappear so people know it is done.

## The input

The text box is the main [affordance](/glossary/affordance) of the whole product, so it deserves care.

- Place it at the bottom, always visible, with a clear send button.
- Let it grow with the text up to a few lines, then scroll inside.
- Enter sends and Shift+Enter adds a new line on desktop. On mobile, the return key adds a line and the send button sends.
- Show what can be attached, and show attachments as removable chips before sending.
- Keep a draft if the person navigates away and comes back.

## Stop, retry and edit

People must stay in control. While a reply streams, the send button should turn into a stop button in the same place. After a reply, offer simple actions: copy, retry and give feedback. Let people edit their last message and resend, because a small change to the question often fixes a bad answer. Keep these actions quiet, at low emphasis below the message, so they do not compete with the text.

```do
caption: Stop sits where send was
text: While the reply streams, the send arrow becomes a square stop icon in the same spot, with a 44px target. One tap stops the reply and keeps what was written so far.
```

```dont
caption: No way to stop
text: The input is disabled during a long reply and the only option is to wait or reload the page, losing the conversation.
```

## Sources and tool calls

When an answer relies on documents or the web, show where it came from. Inline citation markers that link to a list of sources let people check claims without leaving the chat. Sources build trust only if they are real and relevant; a long list of loosely related links does the opposite.

Assistants increasingly use tools: they search, run code, read files or call an API. Make this work visible, but compact. A single line such as "Searched 1press for pricing pages" with an option to expand the details is enough. Hiding tool calls makes results feel like magic and makes errors impossible to understand. Showing every raw step floods the screen. Any action that changes something, such as sending an email or deleting a file, should ask for confirmation first.

## The empty state

A new chat is an [empty state](/glossary/empty-state), and it is the moment people decide what to try. A blank box with "Ask anything" leaves them guessing what the product is good at. Offer three or four specific starting prompts that show real strengths, written as a person would type them. Keep them short and remove them as soon as the conversation starts.

## Errors and limits

Network errors, rate limits and refusals will happen. Say what happened in plain words, keep the person's message so they do not have to retype it, and offer a retry. If a reply was cut short, say so, and offer to continue. A clear [loading state](/glossary/loading-state) and a clear error state are what separate a reliable chat from a fragile one.

```quiz
q: The person scrolls up to reread an earlier answer while a new reply is streaming. What should happen?
- [ ] Keep scrolling to the bottom as new text arrives
- [x] Stay where they are and show a button to jump to the latest message
- [ ] Pause the reply until they scroll back down
why: Auto-scrolling would pull them away from what they chose to read. A jump button keeps them in control.
```

```quiz
q: How should an assistant show that it searched the web before answering?
- [x] A compact, expandable line describing the search, with sources linked in the answer
- [ ] Nothing, so the answer looks clean
- [ ] Every raw request and response printed in full
why: A short visible summary builds trust and lets people inspect details when they want, without flooding the conversation.
```
