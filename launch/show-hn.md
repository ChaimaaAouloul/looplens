# Show HN: LoopLens – Find repeated tool calls in Claude Code and Codex logs

https://github.com/ChaimaaAouloul/looplens

I built LoopLens to answer a question I have when a coding agent runs for a long time. Is it trying a new approach, or reading the same file and running the same command again?

Download the single HTML file from Releases and open it offline. The demo has a read, search and test sequence repeated five times. You can inspect it without giving the app a session log.

The detector looks for adjacent repeated sequences up to 12 calls long. By default it compares normalized arguments exactly. A relaxed mode skips descriptions and timeout settings. A repeated test after a code change can be valuable, so the app leaves the judgment to you.

I'm interested in examples of useful repeats that look like loops. How would you distinguish the two using only tool events? Please use invented examples to keep your logs private.
