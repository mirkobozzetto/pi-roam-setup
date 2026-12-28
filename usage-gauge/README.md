# Usage gauge

How much of the Claude plan is used, beside the session's cost. For Pi Roam 1.12.

![42% of the five hours, and both accounts' limits on hover](docs/home-light.png)

![Near the end, dark](docs/work-dark.png)

- It shows the five-hour limit of the account the session uses, and changes with it. Hover or press it
  for every Claude account the session may use, each with its five hours, its week and when they start again: which one to
  go on with.
- From 80% it warns, from 95% it is red. A week past 80% and fuller than the five hours takes their place.
- Nothing shows for a provider that is not Claude's, for an API key (it has no such limits) and when the usage can't be
  read.

## How it works

Pi keeps nothing of the limits that come with Claude's answers, so `server.ts` asks the address Claude Code's own
`/usage` asks, with the sign-in Pi already has for the account. It asks while a page shows a session on that account, or
the list of accounts, at most once in five minutes an account, and waits longer when Anthropic says so. The token stays on the server and goes to
Anthropic only: the page gets percentages and times. Only an owner of the Pi gets them.

`web.tsx` draws the row under the message box with Pi's own (`ComposerFooterView`) and puts the gauge before its figures.

## Limits

- The address isn't documented. If Anthropic changes it, the gauge goes away and nothing else does.
- After an error the gauge comes back at the next read, five minutes later or more.
- Restarting Pi or applying its plugins asks once more, whenever the last time was.
- An Anthropic provider with settings of its own in `models.json` can't be asked for: no gauge.
- Another plugin that replaces the same row may win over this one.

## Install

It comes with the other plugins of [pi-roam-setup](../README.md#install), and can be switched off alone on Pi's Plugins
page.

## Test it

From the repository's root: `scripts/test.sh e2e usage-gauge` runs a throwaway Pi Roam with its page in a headless
Chromium. The accounts and Anthropic's answers are made up.
