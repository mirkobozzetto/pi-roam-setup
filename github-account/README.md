# GitHub account

The GitHub account a session's agent works with, beside the model picker. For Pi Roam 1.12.

![The account of the session, and the list of this machine's](docs/list-light.png)

![On a phone, dark](docs/phone-dark.png)

- A session starts with its folder's account. Picking another changes this session only, from its agent's next command,
  and stays after a restart of Pi.
- It is orange while the account isn't the folder's, and the list says which one is.
- Everything the agent runs with its commands follows: `git`, the author of its commits, the SSH key, `gh`, and the
  secrets kept for the account.
- With one account on the machine, or in a session that works on another machine, there is no button and nothing
  changes.

## Which accounts

With [hop](https://github.com/mirkobozzetto/hop), its profiles (`~/.config/hop/*.gitconfig`). A folder's account is named
by the nearest `.hop` file above it, or above the main repository of a git worktree kept elsewhere; without one it is
the account hop has in use on the machine.

Without hop, the accounts `gh` is signed in to on github.com, and the one it uses is every folder's. Then only `gh`
follows, and `git` where it signs in through `gh`: the author of a commit stays what git says.

## How it works

Pi runs a session's commands from a process of the session's own, its worker, with the worker's environment.
`worker.ts` puts the account's variables there, those hop sets in a terminal, and takes the last account's away. A tool
waits until they are there: a session that goes on by itself after a restart never starts as someone else. An account
`gh` isn't signed in to gets a token that is refused, rather than leaving `gh` to its own account.

The page gets the accounts' names, never a token or a secret, and only for people who may change the session's model.
The choice is kept in the session's own store.

`web.tsx` wraps the row Pi draws under the message box (`wrap.ts`) and puts the button before the pickers.

## Limits

- It doesn't reach what Pi's server starts instead of the worker: the terminals of the Terminals pane, and the scripts
  of [Requests](../requests/README.md). Nor an MCP server that was started before the change.
- With hop's commit guard (git 2.54 or later), a commit under another account than its folder's is still refused.
- The accounts, the folder's own and the tokens are read when the session's worker starts, when the session moves to
  another folder and at each pick.

## Install

It comes with the other plugins of [pi-roam-setup](../README.md#install), and can be switched off alone on Pi's Plugins
page: the commands are Pi's own again at once.

## Test it

From the repository's root: `node --test github-account/test/*.test.ts` for the accounts alone, and
`scripts/test.sh e2e github-account` for a throwaway Pi Roam with its page in a headless Chromium, whose agents run real
commands. The accounts, `gh` and `hop` are made up.
