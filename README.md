![LoopLens — Find the loops in Claude Code and Codex sessions](banner.png)

# LoopLens

Did your coding agent just read the same file, run the same search and retry the same test five times? Open a session log and see exactly where that happened.

**Try it in 30 seconds.** Download the repository with **Code → Download ZIP**, extract it and open **index.html** in a modern browser. The built-in demo works offline. Select **Calls 19–33** to inspect the five passes of the same three actions.

## Use your own session

1. Find one JSONL file in `~/.claude/projects/` or `~/.codex/sessions/`.
2. Drop it onto LoopLens. The limit is 256 MiB per file.
3. Select a loop to see one pass through the sequence. Check whether the agent was intentionally polling or repeating work.
4. Use **Save summary PNG** to share counts and the tool category timeline. The details panel can contain private command text, paths or patch contents. The export omits those details.

The app reads files in memory and makes no network requests. No API keys or packages are needed.

## What counts as a loop?

For `Read A → Run test → Read A → Run test`, LoopLens counts one loop and two repeated calls. A change in the arguments breaks the match. Object key order is ignored. Detected user prompts and malformed lines break sequences.

The detector looks for adjacent blocks of 1–12 calls. Starting at the leftmost match, it selects the longest complete run, favors shorter patterns on ties and skips the matched span. It considers Claude Code assistant tool_use blocks and Codex response_item function_call and custom_tool_call events. Other events, including tool results, are excluded from the timeline. Calls with the same ID are counted once.

A repeated call can produce a different result. Review the context before interpreting repeats as wasted work. Very long sessions compress multiple calls into each pixel.

## Build with us

The most useful contribution is a small synthetic example that exposes something LoopLens misses. See [the contributor guide](CONTRIBUTING.md) for starter tasks, expected results and the test command.

MIT licensed.

## Command line

Use Node 22+ directly from the checkout. The CLI streams JSONL from a file or standard input and prints aggregate metrics. An optional second file is the baseline. The repeat delta is current minus baseline.

```sh
node cli.js session.jsonl
node cli.js --near --json session.jsonl baseline.jsonl
node cli.js --json - < session.jsonl
```

Relaxed mode ignores top-level descriptions, timeout, timeout_ms, yield_time_ms and outer whitespace in command or cmd. It can group intentional variations. Estimated tokens cover repeated serialized arguments at four UTF-16 units per token, rounded up per call. Estimated seconds sum the time from each preceding call to a repeat. Missing or reversed timestamps make that estimate unavailable. Both measures can include useful work.

### More input formats

You can also supply **OpenAI Chat Completions** messages with assistant `tool_calls` or **Anthropic Messages** with assistant `tool_use` content. Save one message object per JSONL line, including user messages to mark prompt boundaries. Use one conversation per file. Tool results do not interrupt a sequence.
