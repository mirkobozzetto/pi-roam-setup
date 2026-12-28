# Project questions

A tab that stays, before a project's boards and sessions, with every open question of its sessions. For Pi Roam 1.12.

![Five open questions of a project, light](docs/five-light.png)

![A long question, dark](docs/long-dark.png)

- The tab shows how many requests are open, in the colour of warnings: seen without opening it. With none it stays, grey
  and without a number, and its page says so. No sound, nothing that moves.
- The page lists them, the oldest first: questions, accesses, sign-ins, things to make, calls that wait for a yes. Each is
  Pi's own card, under the name of the session that asks and since when. The answer goes to that session.
- `mod+enter` sends the answer and goes on to the next question.
- Answered, declined, withdrawn or expired, here or anywhere else, a request leaves by itself.
- The session's name leads to the question in its conversation.
- `mod+w` goes back to the last session and closes nothing.

![An access among the questions](docs/access-light.png)

![Nothing waits, dark](docs/none-dark.png)

| Command | Key |
| --- | --- |
| Questions | `ctrl+space q` |

## Beside Pi's Inbox

Pi's Inbox holds the same requests: this page is a view of it, and keeps nothing of its own. The Inbox mixes every
project, shows the latest first, opens a request beside the list to answer it, and keeps a history. This page is one
project's, the oldest first, with every answer in place.

## How it works

`open-questions.ts` reads the Inbox again when it says something changed, and `belongs.ts` keeps the project's: those its
sessions ask, whatever place they are about, and those about the project that no session asks. `page.tsx` draws Pi's
`RequestCard` for each, so [Free answer](../free-answer/README.md) works there, and what is typed is shared with the
conversation's card where [Pinned requests](../pinned-requests/README.md) is on.

The page is a view of the project. The coding app gives a project's own view a piece of the address and has no way to
show another one, so `web.tsx` wraps the part that hosts views (`HostedView`, with `wrap.ts`): at the piece `~questions`
it asks for this one. The tab is drawn in the place [Session tabs](../session-tabs/README.md) keeps for it (`tab.tsx`).

Pi updates itself: where the part has another shape, no tab is offered and nothing else changes.

## Limits

- Without Session tabs there is no tab. A phone has no row of tabs, so none there either: Pi's Inbox has the questions.
- Only requests the reader may answer, among the newest 100 of their Inbox, and only of the project's live sessions: an
  archived one's are in the Inbox.
- The page lives in the coding app. A project that opens with another app has no such page.

## Install

It comes with the other plugins of [pi-roam-setup](../README.md#install), and can be switched off alone on Pi's Plugins
page.

## Test it

From the repository's root: `scripts/test.sh e2e project-questions` runs a throwaway Pi Roam with its page in a headless
Chromium.
