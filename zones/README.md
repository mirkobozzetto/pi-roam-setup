# Zones

A thin line marks the pane in use when there is more than one: the chat, a terminal, a widget, whatever shows beside or
below the conversation. Pi's own pane keys then work from everywhere, a terminal and a widget included.

![A terminal below the chat, with the line around it](docs/terminal.png)

| Key | What it does |
| --- | --- |
| `mod+alt+arrow` | Goes to the pane on that side. |
| `ctrl+space`, then `z` | Shows the pane alone, and again brings the others back. |
| `ctrl+tab`, `ctrl+shift+tab` | Shows the next tab of the pane, or the previous one, round. |
| `mod+w` | Closes the pane. On the chat, which never closes, it closes the [session's tab](../session-tabs/README.md). |

`mod` is Cmd on a Mac. The keys are Pi's commands under other names, so add them to
`~/.config/pi/server/default/keybindings.json`:

```json
{
	"pi.layout.focus-left": { "add": ["mod+alt+left"] },
	"pi.layout.focus-down": { "add": ["mod+alt+down"] },
	"pi.layout.focus-up": { "add": ["mod+alt+up"] },
	"pi.layout.focus-right": { "add": ["mod+alt+right"] },
	"pi.layout.next-tab": { "add": ["ctrl+tab"] },
	"pi.layout.previous-tab": { "add": ["ctrl+shift+tab"] },
	"pi.layout.zoom": { "add": ["ctrl+space z"] },
	"pi.layout.close": { "add": ["mod+w"] }
}
```

Without the plugin a widget keeps every key for itself, and a terminal keeps Ctrl+Space and Ctrl+Tab. With it:

- A press in a widget makes its pane the one in use.
- A widget gives up Ctrl+Space, Ctrl+Tab, and with Cmd: Option and an arrow, W, B, K, Shift+T, Shift+Enter, and Shift and an arrow
  outside a text field. It keeps the rest.
- A terminal gives up Ctrl+Space and Ctrl+Tab. The widget or the terminal has the focus again afterwards.

The keys are made for a Mac, and tested on one. Elsewhere `mod` is Ctrl: a terminal keeps Ctrl+W for itself, and a widget
all of them but Ctrl+Space and Ctrl+Tab.

In a browser, some of these keys may be the browser's own: Pi's Mac app leaves them to the page.
