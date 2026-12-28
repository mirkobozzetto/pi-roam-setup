# Pinned requests

Keeps an open request of the shown conversation (a question, an access, a sign-in, a thing to make) just above the
message box while its card is out of sight, to answer it there. For Pi Roam 1.12.

![A question above the message box](docs/open-light.png)

![In dark](docs/open-dark.png)

![The same question folded](docs/folded-light.png)

![On a phone, dark](docs/folded-phone-dark.png)

- It shows only while the conversation's own card is out of sight, and goes once the request is answered, declined,
  withdrawn or expired.
- A question shows whole, as Pi's own card, in at most half of the window; the arrow folds it to a line. On a phone a tall
  one starts folded. So does what is answered in a sheet: its words, and Review, which opens the sheet.
- Several: the oldest first, with "1 of 3" and a button to the next.
- What is typed in a question goes along between the two cards. Its words lead back to the card in the conversation.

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
- Pressed in the instant before its card has loaded, Review unfolds the card instead of opening the sheet.

## Install

It comes with the four other plugins of [pi-roam-setup](../README.md#install), and can be switched off alone on Pi's
Plugins page.

## Test it

From the repository's root: `scripts/test.sh e2e pinned-requests` runs a throwaway Pi Roam with its page in a headless Chromium.
