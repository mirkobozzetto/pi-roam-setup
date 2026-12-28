# Answer look

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/dark.png">
  <img alt="An answer set as a document: a rule and a title above each subject, short lines, a table and code across the whole column" src="docs/light.png" width="720">
</picture>

Sets the agent's answers as a document: lines of about 75 characters, a slightly softer text, real titles, and a rule
above each subject. Tables, code and pictures keep the whole width of the column.

The colours and the font stay Pi's, in light and dark. Your own messages, the agent's steps and documents are left
alone; a message from another agent takes the same look.
Nothing moves while an answer is being written: lines wrap where Pi wraps them.

## Limits

- The rule goes above the first two levels of titles (`#` and `##`). Smaller ones are only bolder.
- Code or a table inside a list keeps the list's width.
- It finds an answer by Pi's own mark, `data-transcript-markdown`. If an update of Pi Roam renames it, answers look as
  Pi draws them again.

Tested with Pi Roam 1.12.0, in Chromium.
