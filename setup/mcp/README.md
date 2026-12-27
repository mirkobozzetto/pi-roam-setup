# MCP servers for Pi Roam

`mcp.example.json` is a machine's MCP file, `~/.config/pi/mcp.json`, which every Pi session reads. Pi expands neither `~`
nor a variable in it, so each path is written in full: put your own where it says `/path/to`.

It shows four servers:

| Server | Tools in Pi | How it starts |
| --- | --- | --- |
| Exa | `mcp__exa__*` | `exa.mjs`, key from the keychain item `pi-exa-api-key` |
| FFF | `mcp__fff__*` | `from-claude.mjs fff --git-only` |
| Firecrawl | `mcp__firecrawl_mcp__*` | `from-claude.mjs firecrawl-mcp` |
| Gemini Image | `mcp__gemini_design_mcp__*` | `from-claude.mjs gemini-design-mcp` |

- `exa.mjs` exists because Pi refuses `headers` and `auth` in this file, and Exa without a key rejects parallel
  searches (5 of 8 on 2026-12-27; 8 of 8 pass with the key). It starts the relay in `relay.mjs`.
- `from-claude.mjs` reads the server's entry in `~/.claude.json` at startup and runs its command with its `env`.
  Claude Code stays the only place with the command and the key.
- `--git-only` serves no tool outside a Git repository, or when the repository is the home folder. Pi starts a
  server in the session's folder, and FFF indexes the repository around it.

Install, from this folder. The key goes to the macOS keychain, typed at the prompt:

```sh
cp mcp.example.json ~/.config/pi/mcp.json    # then edit its paths, and drop what you don't use
security add-generic-password -a "$USER" -s pi-exa-api-key -w
```

`exa.mjs` reads the keychain, so it needs a Mac. `from-claude.mjs` needs Node 22.15 or newer.

A changed key or entry is read when the server restarts, in a new session.
