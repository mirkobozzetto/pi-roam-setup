# Project picker

`mod+p` (Cmd on a Mac), a few letters of a folder, `Enter`: the folder is a project, its main session open and ready to
write in. A folder that already has a project leads back to it, to the session you left it on.

![The picker over a session](docs/light.png)

| Key | What it does |
| --- | --- |
| `mod+p` | Opens the picker, and closes it. It is also in the command menu. |
| Arrows | Mark another folder. |
| `Enter` | Opens the marked one. |
| `Tab` | Goes into it: its own folders show. |
| `mod+d` | Keeps it as a favourite, or no longer. |
| `Escape` | Closes the picker. |

`mod+p` and `mod+d` are commands of Pi: change them in Keyboard shortcuts.

## What it finds

- With nothing typed: your favourites, the last twelve folders opened here, then the usual ones.
- **Words**, in any order, each a part of the folder's path: `gate garden` finds `~/code/garden-gate`. Letters may miss
  within one name, from three typed: `grdn` finds `garden`. Accents and capitals don't matter.
- **A path** from `~/` or `/` is completed, and leads anywhere on the machine. A hidden folder shows once its dot is typed.

It looks four levels below your home folder, for four seconds and 20,000 folders at most, and remembers what it found for
a minute. Folders made by tools (`node_modules`, `dist`, `build`) and a Mac's `Library` are left out. What is deeper is
found by its path, or once it is under a favourite.

## The project it makes

It is named after the folder, at the top of the sidebar's tree, as Pi's own New project would make it, and so is its
session: "garden main", or "garden principal" in French, a name [Session tabs](../session-tabs/README.md) keeps first. Both
take the model that new sessions start with.

A folder is known by where it really is, so a link to it leads to the same project. An archived project doesn't count:
its folder gets a new one. A folder that is gone, or that Pi may not read, says so, and nothing is made.

## Limits

- It shows the folders of the machine Pi runs on, and only to the owner of this Pi: nobody else has the command.
- Favourites and recent folders are kept in the browser, or the Mac app, where you chose them.
- With the focus in a widget, or off a Mac in a terminal, `mod+p` is theirs.
- In the Mac app, macOS may ask once whether Pi may read Desktop, Documents or Downloads. Movies, Music and Pictures are
  found but not looked into.
