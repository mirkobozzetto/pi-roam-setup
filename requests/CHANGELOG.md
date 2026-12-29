# Changelog

## [0.6.0]

- Agents' scripts and checks run without a variable at Pi's start. A plugin that guards `bash` has to read them too: see
  the README's Limits.
- A check runs only if an agent gave it through its tools, never one written in `requests.json` by hand. `watches` are gone.

## [0.5.0]

- The tab and its number are the project's: only what its sessions and those of the projects inside it asked, put in or run.

## [0.4.0]

- Project questions is now **Requests**: beside the questions, of every project now, the tab has what only you can do, who
  and what day is waited for, and the scripts at work.
- Agents put lines in and take them out, and run a long script beside their conversation, with a limit and a Stop.
- One question unfolds at a time.

## [0.3.0]

- Answered, a question gives the cursor to the next one. Cmd+Enter sends from a choice too.

## [0.2.0]

- The tab takes the colour of warnings while something waits.

## [0.1.0]

- First public version.
