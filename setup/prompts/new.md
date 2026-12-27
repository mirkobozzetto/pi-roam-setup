---
description: "Start from zero here: the agent forgets the conversation, which stays on the screen"
argument-hint: "[what to do next, in your own words]"
---
The person asks for a handoff to an empty context: what `/new` or `/clear` does in a terminal. What they want next, in their own words, or nothing: $ARGUMENTS

Call the direct tool `handoff` now, never from a script, as your only step. No summary, no save, no question, not a word before it. A run under way elsewhere is not your concern: nothing is stopped.

Its `text` holds these lines only, filled in, and nothing of this conversation:

> The person started from zero with /new. What came before is out of your context on purpose: don't look it up and don't go on with it, unless they ask. Answer in <their language>.
> <With words above: "Their request, word for word: …", to act on now. With none: "Answer with one short line saying that you start from zero and are ready, then wait.">

Without a `handoff` tool, say in one line that the New session command gives an empty conversation.
