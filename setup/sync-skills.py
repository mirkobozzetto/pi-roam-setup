#!/usr/bin/env python3
"""Expose the Claude Code skills and instructions to Pi Roam.

Run again after adding a skill, or after editing CLAUDE.md, a rule or the
note.

Pi Roam reads skills from ~/.config/pi/skills and ~/.agents/skills, and fills
its `/` menu from ~/.config/pi/prompts. This links each skill (no copy: the
source stays the single version) and writes one `/name` prompt per skill.

Every skill is offered except those switched off in Claude Code and those
the `off` file names: a new Claude skill needs no edit anywhere.

Pi Roam reads its global instructions from ~/.config/pi/AGENTS.md. That file is
assembled from ~/.claude/CLAUDE.md, the rules Claude Code always loads (those
without `paths`), and the `note`, which says what differs in Pi Roam.

Only what this script made is ever replaced: links in skills/ to a skill it
found or to one that is gone, prompt files carrying the `generated-by` field,
and an AGENTS.md starting with it.

What is yours stays in ~/.config/pi/sync-skills.json, every key optional:

    {
      "skills": ["~/code/my-skills/*"],
      "off": "~/dotfiles/pi/skills-off.txt",
      "note": "~/dotfiles/pi/note.md"
    }

`skills` are folders holding a SKILL.md, read before ~/.claude/skills; `off`
lists skill names, one per line, # for a comment.
"""
import json
import re
from glob import glob
from pathlib import Path

HOME = Path.home()
CLAUDE = HOME / ".claude"
PI = HOME / ".config/pi"
SKILLS = PI / "skills"
PROMPTS = PI / "prompts"
AGENTS = PI / "AGENTS.md"
CONFIG = PI / "sync-skills.json"
MARK = "generated-by: sync-skills"
NAME = re.compile(r"[\w-]+")
# Pi Roam already reads these: they only need their `/name` prompt.
SHARED = HOME / ".agents/skills"


def read_json(path):
    return json.loads(path.read_text()) if path.exists() else {}


def sources(config):
    """The SKILL.md files by source: the first source of a name wins, as in Pi Roam."""
    here = Path(__file__).resolve().parent
    own = [Path(folder).expanduser() for folder in config.get("skills", [])]
    folders = [here / "*", *own, CLAUDE / "skills/*"]
    return [sorted(map(Path, glob(f"{folder}/SKILL.md"))) for folder in folders]


def field(text, key):
    """A top-level frontmatter value: plain, quoted or block."""
    front = re.match(r"---\n(.*?)\n---", text, re.S)
    found = front and re.search(
        rf"^{key}:[ \t]*(.*(?:\n[ \t]+.*)*)", front[1], re.M
    )
    if not found:
        return ""
    value = re.sub(r"^[|>][+-]?\s*\n", "", found[1])
    return " ".join(value.split()).strip("\"'")


def write_instructions(note):
    head = f"<!-- {MARK}"
    if AGENTS.is_symlink() or (
        AGENTS.exists() and not AGENTS.read_text().startswith(head)
    ):
        print(f"kept as is, written by hand: {AGENTS}")
        return
    rules = sorted((CLAUDE / "rules").glob("**/*.md"))
    always = [r for r in rules if not field(r.read_text(), "paths")]
    found = [f for f in [CLAUDE / "CLAUDE.md"] if f.exists()] + always
    # A note named and missing is an error, not a rule left out in silence.
    found += [note] if note else []
    if not found:
        return
    parts = [f"{head}. Do not edit: edit the sources, then run sync-skills.py. -->"]
    for source in found:
        name = f"~/{source.relative_to(HOME)}" if source.is_relative_to(HOME) else source
        parts.append(f"<!-- source: {name} -->\n\n{source.read_text().strip()}")
    AGENTS.write_text("\n\n".join(parts) + "\n")
    print(f"AGENTS.md assembled from {', '.join(s.name for s in found)}")


def main():
    config = read_json(CONFIG)
    settings = read_json(CLAUDE / "settings.json")
    off = {k for k, v in settings.get("skillOverrides", {}).items() if v == "off"}
    if "off" in config:
        text = Path(config["off"]).expanduser().read_text()
        off |= {line.split("#")[0].strip() for line in text.splitlines()} - {""}

    groups = [(files, True) for files in sources(config)]
    ours = {file.parent.resolve() for files, _ in groups for file in files}
    groups.append((sorted(SHARED.glob("*/SKILL.md")), False))

    SKILLS.mkdir(parents=True, exist_ok=True)
    PROMPTS.mkdir(parents=True, exist_ok=True)
    for old in SKILLS.iterdir():
        if old.is_symlink() and (not old.exists() or old.resolve() in ours):
            old.unlink()
    for old in PROMPTS.glob("*.md"):
        if MARK in old.read_text():
            old.unlink()

    seen, linked = set(), 0
    for files, link in groups:
        for file in files:
            folder = file.parent
            if folder.name in off or folder.suffix == ".zip":
                continue
            text = file.read_text()
            name = field(text, "name") or folder.name
            description = field(text, "description")
            if name in off or name in seen or not description or not NAME.fullmatch(name):
                continue
            seen.add(name)
            path = file
            if link:
                target = SKILLS / name
                if target.exists():
                    print(f"kept as is, made by hand: {target}")
                    continue
                target.symlink_to(folder.resolve())
                path = target / "SKILL.md"
                linked += 1
            prompt = PROMPTS / f"{name}.md"
            if prompt.exists():
                print(f"kept as is, written by hand: {prompt}")
                continue
            hint = field(text, "argument-hint")
            prompt.write_text(
                "---\n"
                f"description: {json.dumps(description[:160], ensure_ascii=False)}\n"
                + (f"argument-hint: {json.dumps(hint, ensure_ascii=False)}\n" if hint else "")
                + f"{MARK}\n---\n"
                f"Use the `{name}` skill: read `{path}` in full, then follow it.\n\n"
                "Arguments: $ARGUMENTS\n"
            )
    print(f"{linked} skills linked, {len(seen)} commands in the / menu")
    write_instructions(Path(config["note"]).expanduser() if "note" in config else None)


if __name__ == "__main__":
    main()
