"""The script on a made-up home: nothing of the real one is read or written."""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).with_name("sync-skills.py")


class SyncSkills(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.home = Path(folder.name).resolve()
        self.pi = self.home / ".config/pi"
        self.skill(".claude/skills/bake", "bake", "Bakes bread")
        self.skill("mine/skills/knit", "knit", "Knits a scarf")
        self.skill("mine/skills/bake-mine", "bake", "Bakes my way")

    def write(self, path, text):
        file = self.home / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(text)
        return file

    def skill(self, folder, name, description):
        self.write(f"{folder}/SKILL.md", f"---\nname: {name}\ndescription: {description}\n---\n")

    def run_it(self, **config):
        if config:
            self.write(".config/pi/sync-skills.json", json.dumps(config))
        env = {**os.environ, "HOME": str(self.home)}
        return subprocess.run([sys.executable, SCRIPT], env=env, capture_output=True, text=True)

    def test_works_without_claude_or_a_configuration(self):
        (self.home / ".claude").rename(self.home / "elsewhere")
        self.assertEqual(self.run_it().returncode, 0)
        self.assertFalse((self.pi / "AGENTS.md").exists())
        self.assertTrue((self.pi / "skills/sessions").is_symlink())

    def test_reads_what_is_personal_from_the_configuration(self):
        self.write(".claude/CLAUDE.md", "Be kind.")
        self.write(".claude/rules/always.md", "Always.")
        self.write(".claude/rules/some.md", "---\npaths: x\n---\nSometimes.")
        self.write("mine/note.md", "In Pi, look left.")
        self.write("mine/off.txt", "# not here\nsessions # too long\n")
        done = self.run_it(skills=["~/mine/skills/*"], off="~/mine/off.txt", note="~/mine/note.md")
        self.assertEqual(done.returncode, 0, done.stderr)
        links = {link.name: link.resolve() for link in (self.pi / "skills").iterdir()}
        mine = self.home / "mine/skills"
        self.assertEqual(links, {"bake": mine / "bake-mine", "knit": mine / "knit"})
        self.assertIn("Bakes my way", (self.pi / "prompts/bake.md").read_text())
        agents = (self.pi / "AGENTS.md").read_text()
        for text in ["Be kind.", "Always.", "<!-- source: ~/mine/note.md -->\n\nIn Pi, look left."]:
            self.assertIn(text, agents)
        self.assertNotIn("Sometimes.", agents)

    def test_a_note_named_and_missing_is_an_error(self):
        self.assertNotEqual(self.run_it(note="~/gone.md").returncode, 0)

    def test_replaces_only_what_it_made(self):
        self.assertEqual(self.run_it().returncode, 0)
        mine = self.write(".config/pi/prompts/mine.md", "By hand.")
        agents = self.write(".config/pi/AGENTS.md", "By hand.")
        other = self.home / "other"
        other.mkdir()
        (self.pi / "skills/other").symlink_to(other)
        (self.home / ".claude/skills/bake").rename(self.home / "bake")
        self.assertEqual(self.run_it().returncode, 0)
        self.assertEqual((mine.read_text(), agents.read_text()), ("By hand.", "By hand."))
        self.assertTrue((self.pi / "skills/other").is_symlink())
        self.assertFalse((self.pi / "skills/bake").is_symlink())
        self.assertFalse((self.pi / "prompts/bake.md").exists())


if __name__ == "__main__":
    unittest.main()
