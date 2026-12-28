# Pinned requests

Keeps an open request of the shown conversation (a question, an access, a sign-in, a thing to make) just above the
message box while its card is out of sight, to answer it there. For Pi Roam 1.12.

![A question above the message box](docs/open-light.png)

![In dark](docs/open-dark.png)

![Three requests, one unfolded](docs/several-light.png)

![All hidden](docs/hidden-light.png)

![On a phone, dark](docs/hidden-phone-dark.png)

- It shows only while the conversation's own card is out of sight, and goes once the request is answered, declined,
  withdrawn or expired.
- The oldest shows whole, as Pi's own card, in at most half of the window. The head above it hides it without leaving the
  message: one line stays, with the number of requests in the colour of warnings. Another press brings it back.
- Several: a list of their words, one unfolded at a time. The head hides them all at once.
- `mod+enter` sends the answer and goes on to the next request, the cursor in its field if you were writing, else on its
  first choice. After the last one it is back in the message.
- Hidden, they stay so from one session to the next, and a new one only adds to the number, until all are answered. On a
  phone they start hidden.
- What is typed in a question goes along between the two cards. A link leads back to the card in the conversation.

## How it works

Pi has no slot above the message box: `ComposerParts` has places in it, beside it and below it only. `web.tsx` wraps
three parts of Pi's page (`wrap.ts`): the session's composer, with the request above it (`pinned.tsx`); the request card,
which tells whether it is in sight; and the question's form, whose words the two cards share (`sides.tsx`, `shared.ts`).
The requests are the person's Inbox's (`open-requests.ts`), and the pinned card is Pi's own `RequestCard`: its rights,
buttons and sheets are Pi's.

Pi updates itself: a composer or a card of another shape is left alone, and nothing is pinned.

## Limits

- Only requests the reader may answer, among the newest 100 of their Inbox.
- A subagent's request is pinned in the subagent's own view, not in the main conversation.

## Install

It comes with the four other plugins of [pi-roam-setup](../README.md#install), and can be switched off alone on Pi's
Plugins page.

## Test it

From the repository's root: `scripts/test.sh e2e pinned-requests` runs a throwaway Pi Roam with its page in a headless Chromium.
