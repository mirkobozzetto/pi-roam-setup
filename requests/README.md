# Requests

A tab that stays, before a project's boards and sessions, with all that waits: for your answer, for something only you can
do, for someone or a day, and the scripts at work. For Pi Roam 1.12.

Each project has its own: what its sessions asked, put in or run, and those of the projects inside it. An archived
session's lines go where the file's `main` session is, and what belongs to no project shows in all of them.

![The four lists, dark](docs/lines-dark.png)

- **Questions**: every open request of the agents, the oldest first, one unfolded at a time, with Pi's own form.
  `mod+enter` sends and goes on to the next. The session's name leads to the question in its conversation.
- **To do**: what only you can do, and where. Tick it: its session is told. Ticked by mistake, it stays for a few seconds.
- **Waiting**: people first, the longest wait on top, then days, then what has no date, folded.
- **Scripts at work**: what an agent runs beside its conversation, for how long, and when it stops by itself. Stop ends it
  with all it started.

A settled line says so, then leaves by itself. The tab's number counts what waits for you alone: questions and things to
do. No sound, nothing that moves. `mod+w` goes back to the last session and closes nothing.

![A project's questions, light](docs/five-light.png)

![A script at work, dark](docs/script-dark.png)

| Command | Key |
| --- | --- |
| Requests | `ctrl+space q` |

## What agents get

Tools behind code mode, `mirko__requests__<verb>`:

| Tool | What it does |
| --- | --- |
| `todo` | puts in something only a person can do |
| `wait` | puts in something waited for: `who`, a day (`on`, `at`), or an event with no date (`once`) |
| `change`, `settle` | changes a line; takes it out, with why |
| `list` | every line with its details, and the scripts at work |
| `run` | runs a long shell command and answers at once: the conversation stays free |
| `stop` | stops a script |

The session that put a line in is told, as a message, when its day comes and when it is ticked. A script's session is told
its end with the last lines it printed. Nobody asks again and again meanwhile.

A line may have a **check**: a command, how long it may take, and what it should print. Good, nobody is told, and a line
checked once leaves. Not good, too long or lost, its session is told, once.

## Where it is kept

In `~/.local/state/pi-requests` (`PI_REQUESTS` names another folder), yours alone:

- `requests.json`: the lines, to read and to edit. It is read again every fifteen seconds and before each change; one that
  can't be read is shown as such and never written over. `main` is the session told where a line names none, or its own
  is archived; `tickets` is what a ticket's name follows in its address; `language` (`en`, `fr`) what sessions are told in.
- `watches` in that file are scripts run again and again, about no line: `{ "id", "title", "run", "folder", "every",
  "minutes" }`, in minutes.
- `done.jsonl`: every line that left, when and why.
- `runs/`: each script's output and exit code, for seven days.

## How it works

`desk.ts` keeps the folder and `scripts.ts` the scripts. A script is a process group whose own shell ends it at its limit:
Pi may restart, or this plugin be changed, and the next one picks up what still runs. `server.ts` looks every fifteen
seconds at what is due. `worker.ts` gives the agents their tools, `page.tsx` draws the lists, and the questions are Pi's
own requests, read from its Inbox.

The page is a view of the project. The coding app gives a project's own view a piece of the address and has no way to
show another one, so `web.tsx` wraps the part that hosts views (`HostedView`, with `wrap.ts`): at the piece `~requests`
it asks for this one. The tab is drawn in the place [Session tabs](../session-tabs/README.md) keeps for it (`tab.tsx`).
Where the part has another shape, no tab is offered and nothing else changes.

## Limits

- **It runs no command by default**: no `run`, no check, no watch, so Scripts at work stays empty. They run as you, and a
  plugin that guards `bash` by its name doesn't read them until it knows `mirko__requests__run`, and the `check` of
  `mirko__requests__wait` and `__change`. Once it does, start Pi with `PI_REQUESTS_COMMANDS=on`.
- `run` and checks need a conversation that runs commands on the machine Pi runs on. A Private session has no part in
  Requests, every session's agents read it, unless the file names it as its `main`.
- The lists but Questions are the owners' alone.
- Not on Windows, which has no process groups.
- One Pi at a time on a folder: two would check and tell twice.
- Without Session tabs there is no tab. A phone has no row of tabs, so none there either: Pi's Inbox has the questions.
- Only requests the reader may answer, among the newest 100 of their Inbox. An archived session's are in the Inbox.

## Install

It comes with the other plugins of [pi-roam-setup](../README.md#install), and can be switched off alone on Pi's Plugins
page. It was Project questions until 0.4.

## Test it

From the repository's root: `scripts/test.sh unit` for the file, the desk and real scripts; `scripts/test.sh e2e requests`
for a throwaway Pi Roam with its page in a headless Chromium.
