# I built a local viewer for repeated Claude Code and Codex tool calls

I'm the author of LoopLens. I wanted to inspect what happens between an agent starting a task and reporting it finished.

The demo shows 80 tool calls. Select calls 19–33 and you'll see the same three operations five times. Search for router and the view jumps to another loop. You can also compare repeat counts between two sessions.

The app is a single HTML file. It works offline and reads JSONL locally. There’s a Node CLI for anyone who prefers a terminal. The estimates are rough, especially for commands that wait on another process.

What would you want to see when investigating a long agent run? If you have a case that would fool this detector, an invented sequence of tool names is enough.

https://github.com/ChaimaaAouloul/looplens
