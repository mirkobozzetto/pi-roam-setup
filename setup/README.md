# Settings

What I put around Pi Roam, to copy piece by piece. Installing the plugins brings none of it, and nothing here needs them,
except the keys of the session tabs.

`~/.config/pi` is Pi Roam's folder on a Mac. On Linux it is `$XDG_CONFIG_HOME/pi`, `~/.config/pi` by default. Run the
commands from the root of a clone. A link follows the clone: `git pull` updates what you use.

| What | Where it goes |
| --- | --- |
| [`keybindings.json`](keybindings.json): [Herdr](https://github.com/herdrdev/herdr)'s keys, and the ones the session tabs need | `ln -s "$PWD/setup/keybindings.json" ~/.config/pi/server/default/keybindings.json` |
| [`prompts/`](prompts): `/new`, `/space`, `/tab` and `/account` | `ln -s "$PWD"/setup/prompts/*.md ~/.config/pi/prompts/` |
| [`session-finder/`](session-finder/SKILL.md): `/sessions`, which finds a Claude Code session and picks it up in Pi | `ln -s "$PWD/setup/session-finder" ~/.config/pi/skills/sessions` |
| [`sync-skills.py`](sync-skills.py): Claude Code's skills and instructions, in Pi | `python3 setup/sync-skills.py` |
| [`mcp/`](mcp/README.md): Exa with a key, and Claude Code's own MCP servers, in Pi | [its page](mcp/README.md) |

You have a `keybindings.json` already? Copy the lines you want into it instead. Its last two entries are for a Belgian
keyboard: drop them on another one.

## The four commands

They take plain words, and answer in the language of the person.

- `/new [what to do next]` empties the agent's context, as `/clear` does in Claude Code. The conversation stays on the
  screen, under a line that says where the new context starts.
- `/space <name and folder>` makes a project with this conversation as its main session.
- `/tab <task or brief>` opens another session in it, gives it its task, and has it report back here.
- `/account <what you want>` connects, moves or changes an AI account. It never asks for a key in the chat.

## Claude Code's skills in Pi

`sync-skills.py` links each skill of `~/.claude/skills` into Pi, writes a `/name` command for it, and assembles Pi's
`AGENTS.md` from `~/.claude/CLAUDE.md` and the rules Claude Code always loads. It replaces only what it made: an
`AGENTS.md` or a command written by hand stays. Run it again after a change.

More folders of skills, skills to leave out and a note for Pi alone go in `~/.config/pi/sync-skills.json`, which the head
of the script describes. `sessions` comes along by itself, as this folder holds it.

## Finding a session

`/sessions` reads the Claude Code sessions of `~/.claude` on this machine and changes nothing there. What looks like a
secret is masked before the agent sees it. The names of Herdr's tabs come from its command,
[`hc`](https://github.com/herdrdev/herdr-core): without it the sessions show under their own names, and a line says so.
