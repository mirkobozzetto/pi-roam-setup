# Pirouette

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/dark.png">
  <img alt="Pi Roam with a row of session tabs, a picture in the conversation, a question above the message box and an account button" src="docs/light.png" width="720">
</picture>

Fourteen plugins for [Pi Roam](https://github.com/earendil-works/pi/tree/main/apps/roam), and the settings I use around them.

## Install

```sh
pi-roam plugin install git:github.com/mirkobozzetto/pirouette
```

Or on Pi's Plugins page: Add plugin, then `git:github.com/mirkobozzetto/pirouette`. That line follows `main`. To stay on
one version, end it with its tag: `git:github.com/mirkobozzetto/pirouette@v0.1.0`.

Tested with **Pi Roam 1.12.0**, in the Mac app. On GitHub the checks run on Linux, against the npm package.

## What each plugin does

All fourteen come on. Each switches off alone on the Plugins page, or with `pi-roam plugin off`, and the others stay.

| Plugin | What it does | Its name in Pi |
| --- | --- | --- |
| [Session tabs](session-tabs/README.md) | A project's sessions as a row of tabs, with their model's logo and what they are doing, those on a local model marked private or public. Keys to walk through them, close and reopen, and a full view of the conversation. | `mirko.session-tabs` |
| [Chat images](chat-images/README.md) | The pictures attached to a message as thumbnails, in place of their file chip. | `mirko.chat-images` |
| [Free answer](free-answer/README.md) | A field for your own words under the choices of a question an agent asks. | `mirko.free-answer` |
| [Account switch](account-switch/README.md) | An account button beside the model picker, whose list then holds that account's models only. | `mirko.account-switch` |
| [GitHub account](github-account/README.md) | The GitHub account a session's agent works with, its folder's to begin with, in a button that changes it for this session only. With [hop](https://github.com/mirkobozzetto/hop) or `gh`. | `mirko.github-account` |
| [Pinned requests](pinned-requests/README.md) | An open question stays above the message box while its card is out of sight. | `mirko.pinned-requests` |
| [Requests](requests/README.md) | A tab before the sessions with all that waits: the agents' questions, what only you can do, who and what day is waited for, and the long scripts at work, each with a Stop. It needs Session tabs. | `mirko.requests` |
| [Scroll keeper](scroll-keeper/README.md) | In the Mac app and Safari, scrolling up a long conversation no longer throws you to its top. | `mirko.scroll-keeper` |
| [Paste text](paste-text/README.md) | A long pasted text shows in the message box, in place of its "Pasted, 20 lines" chip. | `mirko.paste-text` |
| [History keys](history-keys/README.md) | `Cmd+Left` and `Cmd+Right` go to the previous and the next page, but move the caret in a text being written. | `mirko.history-keys` |
| [Answer look](answer-look/README.md) | The agent's answers as a document: shorter lines, softer text, real titles and a rule between subjects. | `mirko.answer-look` |
| [Zones](zones/README.md) | A thin line around the pane in use, and Pi's pane keys from a terminal and a widget too. | `mirko.zones` |
| [Usage gauge](usage-gauge/README.md) | How much of the session's Claude plan is used, beside the cost: the five-hour limit, and every Claude account's limits on hover. | `mirko.usage-gauge` |
| [Project picker](project-picker/README.md) | `Cmd+P`, a few letters of a folder, `Enter`: it is a project, with its main session ready to write in. A folder that has one leads back to it. | `mirko.project-picker` |

**Closing a tab archives its session.** `mod+w` (Cmd on a Mac) does what Pi's own Archive session does. Nothing is lost:
`mod+shift+t` brings the last one back, and so does Restore session. A session at work is asked about first, and the main
one, whose name ends with "main", never closes.

### Two keys to free

Pi gives two of the tabs' keys to commands of its own. Add this to `~/.config/pi/server/default/keybindings.json`:

```json
{
	"pi.terminals.new": { "remove": ["mod+shift+t"] },
	"pi.transcript.chat-mode": { "remove": ["mod+shift+enter"] }
}
```

The first is for reopening a tab. The second is for the **full view**: `mod+shift+enter` leaves the title bar and the
conversation, and the same key brings the sidebar and the panes back as they were. Chat mode keeps its button beside the
message box.

![The conversation alone](session-tabs/docs/full-view.png)

## Limits

- The first seven change parts of Pi's page that have no slot for a plugin, and Free answer one check of its server too. An
  update of Pi Roam can break that. A part of another shape is left alone, so what you should see then is Pi's own.
- Free answer lets a written answer through for any question with choices, as Pi's server can't tell who asked it.
- Session tabs replaces the look of the title bar: another plugin doing so conflicts with it. It draws no tabs on a phone.
- In a web browser, `mod+w` belongs to the browser. The Mac app leaves it to the page.
- Installed from source, a plugin's server code runs with access to all of your Pi's data. Read it first: it is short.

Each plugin's page says the rest.

## Alternatives

- [Session Kit](https://github.com/fmeiraf/pi-roam-session-kit): tabs coloured by project, and several chats and
  documents in one session.
- [Codex UI](https://github.com/Destiner/pi-roam-codex): tabs and thumbnails too, as part of another look for the whole page.
- [Inline images](https://github.com/rolandkakonyi/pi-roam-inline-image): the pictures of the agent's answers, where Chat
  images shows yours.
- [Questions](https://github.com/gdezan/pi-gd/tree/main/roam/plugins/questions) and
  [Ask](https://github.com/PedroKlein/pi-roam-plugins/tree/main/plugins/ask): richer question forms, with a tool of their
  own for the agent. Free answer and Pinned requests keep Pi's.

I read their pages and did not try them all. The [community directory](https://github.com/exomoon0/pi-roam-directory)
lists many more.

## Remove

```sh
pi-roam plugin remove git:github.com/mirkobozzetto/pirouette
```

The fourteen stop at once, and Pi's own parts are back. Closed tabs stay archived: Restore session brings them back. The order
of your tabs is kept, in case you install again.

## The settings

[`setup/`](setup/README.md) holds what goes around the plugins, to copy piece by piece: keys in the manner of
[Herdr](https://github.com/herdrdev/herdr), the commands `/new`, `/space`, `/tab`, `/account` and `/sessions`, Claude
Code's skills and MCP servers in Pi. The install above brings none of it.

## Work on it

```sh
git clone https://github.com/mirkobozzetto/pirouette && cd pirouette
pi-roam plugin install "$PWD"      # a folder is watched: edit, then Apply on the Plugins page
scripts/test.sh check              # TypeScript, Biome, pi-roam plugin check
scripts/test.sh unit               # the rules alone, and setup/
scripts/test.sh e2e                # a throwaway Pi Roam with its page in a headless Chromium
scripts/check-private.sh           # no key and no personal path, in the files and in the history
```

On a Mac the tests use the Node and the Pi Roam of the installed app: nothing to install. Elsewhere, run
`npm ci --ignore-scripts` in `ci/` and set `PI_ROAM_MODULES=ci/node_modules`.

MIT. Pi Roam is Earendil's, and the logos in the tabs are their owners'.
