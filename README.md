<div align="center">

# LoopLens

**How many times did your AI agent run the same test?**

Find repeated tool calls in Claude Code, Codex, Copilot and Gemini sessions.
Try the demo in your browser. Your logs stay on your machine.

[![Checks](https://github.com/ChaimaaAouloul/looplens/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/ChaimaaAouloul/looplens/actions/workflows/check.yml)
[![Release](https://img.shields.io/github/v/release/ChaimaaAouloul/looplens?color=92cf79)](https://github.com/ChaimaaAouloul/looplens/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-93ded0)](LICENSE)

**[Try the live demo](https://chaimaaaouloul.github.io/looplens/#demo)** · [Démo en français](https://chaimaaaouloul.github.io/looplens/fr.html#demo) · [Download for offline use](https://github.com/ChaimaaAouloul/looplens/releases/latest/download/looplens.html)

[Website](https://chaimaaaouloul.github.io/looplens/) · [Guide](https://chaimaaaouloul.github.io/looplens/guide.html) · [Try the CLI](#try-the-cli) · [Supported logs](#supported-input-formats) · [Catch regressions in CI](#catch-regressions-in-ci)

</div>

[![LoopLens replay showing the selected loop, a search for router and the French light theme](docs/demo.gif)](https://chaimaaaouloul.github.io/looplens/#demo)

## The fifth test run is the clue

[Open the full-screen demo](https://chaimaaaouloul.github.io/looplens/looplens.html) and select **Calls 19–33**. The built-in demo uses synthetic data, so you can explore it before opening a private log.

```text
19–21   Read src/auth/session.ts  →  Grep src/auth  →  npm test -- session
22–24   Same three calls
25–27   Same three calls
28–30   Same three calls
31–33   Same three calls
```

**15 calls. 5 passes. 12 repeats.** There’s no edit between those test runs. Was the agent waiting for a change, or stuck? Zoom in on the loop, then search for `router` to see a different pattern.

| Question | Where to look |
| --- | --- |
| Did the agent retry with a longer timeout? | Turn on **Include near matches** and inspect changed retries. |
| Where did it start? | Find the loop by **Source line** or **Call position** from a detailed JSON report. |
| Did my prompt change help? | Load the new session first, then **Compare file** with the old one. Compare repeat rates when lengths differ. |
| Can I share the result? | **Save summary PNG** exports the timeline and counts. Commands, file paths and patch contents stay out of the image. |

<details>
<summary>Desktop and mobile screenshots</summary>

<img src="docs/overview.png" width="68%" alt="Dark desktop session with source line 22 selected inside calls 19–33">
<img src="docs/mobile.png" width="23%" alt="French light theme with source lookup and a filtered loop on mobile">

</details>

## Analyze a local session

1. Find one JSONL file in `~/.claude/projects/` or `~/.codex/sessions/`.
2. Drop it onto LoopLens. The limit is 256 MiB per file.
3. Select a loop to see one pass through the sequence. Check whether the agent was intentionally polling or repeating work.
4. Turn on **Include near matches** to group calls with small metadata changes. **Compare file** adds a baseline and shows the difference in repeat counts. In near-match mode, search also checks retry descriptions and timeout fields across passes. Filters affect the list only.
5. Choose **Save JSON** for the same aggregate report as the CLI’s `--json` option, including a comparison if loaded. Choose **Save loops JSON** for the matching mode and locations of every loop in both sessions. Search text, filenames and raw arguments stay out of the report.
6. Use **Save summary PNG** to share counts, matching mode and the tool category timeline. The details panel can contain private command text, paths or patch contents. The export omits those details.

The app reads files in memory and makes no network requests. No API keys or packages are needed.

To keep the guides and sample logs available offline, extract the [website ZIP](https://github.com/ChaimaaAouloul/looplens/releases/latest/download/looplens-site.zip) and open `index.html`. The viewer is included.

Choose a synthetic log in the guide, then press **Enter** on the focused download link. Open the downloaded JSONL in the viewer. Each example below contains one loop with two repeated calls.

| Source log | English guide | Guide français |
| --- | --- | --- |
| [Claude Code](examples/claude-code.jsonl) | [Claude Code log](https://chaimaaaouloul.github.io/looplens/guide.html#claude-code) | [Journal Claude Code](https://chaimaaaouloul.github.io/looplens/guide-fr.html#claude-code) |
| [Codex](examples/codex.jsonl) | [Codex log](https://chaimaaaouloul.github.io/looplens/guide.html#codex) | [Journal Codex](https://chaimaaaouloul.github.io/looplens/guide-fr.html#codex) |
| [GitHub Copilot SDK](examples/copilot-sdk.jsonl) | [Copilot SDK log](https://chaimaaaouloul.github.io/looplens/guide.html#copilot-sdk) | [Journal du SDK Copilot](https://chaimaaaouloul.github.io/looplens/guide-fr.html#copilot-sdk) |
| [Gemini CLI](examples/gemini-cli.jsonl) | [Gemini CLI log](https://chaimaaaouloul.github.io/looplens/guide.html#gemini-cli) | [Journal Gemini CLI](https://chaimaaaouloul.github.io/looplens/guide-fr.html#gemini-cli) |

### Troubleshoot an import

To reproduce a skipped line, run `node cli.js --strict --loops examples/malformed-recovery.jsonl` from the repository root. Expect exit code 3 and `Invalid JSON line` at line 2. The JSON report still contains three calls and one repeat on lines 4–5.

Paste `examples/malformed-recovery.jsonl` into the live guide’s sample filter and press **Enter** to focus the download. Open the sample in the viewer. Under **Import details**, choose **Explain line** to inspect line 2. Switch to **Call position** and enter 2 to select the loop that begins on line 4. [English walkthrough](https://chaimaaaouloul.github.io/looplens/guide.html#malformed-recovery) · [Guide français](https://chaimaaaouloul.github.io/looplens/guide-fr.html#malformed-recovery)

Use UTF-8 with one JSON object per line. If the viewer or CLI reports invalid UTF-8, re-export the complete file or convert a copy locally from its original encoding. The viewer keeps the previous session visible when decoding fails. LoopLens skips records with tool arguments nested more than 128 levels deep. A malformed JSON line interrupts a loop, and analysis resumes on the next line.

## What counts as a loop?

For `Read A → Run test → Read A → Run test`, LoopLens counts one loop and two repeated calls. A change in the arguments breaks the match. Object key order is ignored. Detected user prompts and malformed lines break sequences.

The detector looks for adjacent blocks of 1–12 calls. Starting at the leftmost match, it selects the longest complete run, favors shorter patterns on ties and skips the matched span. Only tool calls appear in the timeline. Calls with the same ID are counted once per agent and session.

A repeated call can produce a different result. Review the context before interpreting repeats as wasted work. For very long sessions the timeline samples one call per pixel. Category totals still include every call.

## Try the CLI

With Node.js 22+ and Git, run a complete example without installing dependencies.

```sh
git clone https://github.com/ChaimaaAouloul/looplens.git
cd looplens
node cli.js examples/multi-step.jsonl
```

The [sample](examples/multi-step.jsonl) reads a file and runs a test twice. LoopLens finds one two-step loop, with **2 repeats out of 4 calls**.

Run `node cli.js --help` for examples, limits and exit codes. Use `-` for standard input once, in either position. If a filename starts with `--`, put all options first and use `--` before the paths, as in `node cli.js --json -- --session.jsonl baseline.jsonl`.

```sh
# Inspect call positions and source lines in a detailed report
node cli.js --loops examples/multi-step.jsonl

# Compare a new session with a baseline, allowing small retry variations
node cli.js --near --json session.jsonl baseline.jsonl

# Stream a log from standard input
node cli.js --json - < session.jsonl
```

<details>
<summary>Read the JSON fields, timing coverage and import diagnostics</summary>

Run `node cli.js --loops examples/claude-code.jsonl` for JSON with a `matchingMode` (`exact` or `near`), `categories` totals, detected `sources`, `singleStepLoops` and `multiStepLoops` counts, and a `loopDetails` array per session. Each entry lists its own `sources` in encounter order and gives one-based inclusive call positions (`firstCall`, `firstRepeatCall` and `lastCall`), JSONL source lines (`firstLine`, `firstRepeatLine` and `lastLine`), pattern width, passes, repeats, estimated tokens and seconds. `firstPassLines` lists each step’s physical line in order, including repeated numbers when multiple calls share a line. Within each loop, `exactRepeats` and `changedRepeats` compare each repeated call with the same step in the first pass. For a whole file or a single loop, compare `timedIntervals` with `repeats` to see how many repeat intervals have usable timing. When seconds are unavailable, `timingIssues` lists missing timestamps, reversed timestamps or both. For each file and loop, `firstUntimedRepeatCall` gives the one-based position in the file of the first repeat whose interval could not be measured. Use it with `firstUntimedRepeatLine` to distinguish calls on the same JSONL line. Check both that call and the preceding call. Both values are null when all intervals are measurable or there are no repeats. The report includes `totalArgumentTokens` and `repeatedArgumentTokenShare`, a fraction from 0 to 1 or null when there are no argument tokens. It omits tool names and arguments.

Detailed reports include `diagnostics.lines` (physical input lines), `blankLines` and `duplicateCalls` (replayed tool IDs skipped on valid lines). `timestampedCalls` counts calls with usable timestamps. `malformedLines` lists the first 20 malformed line numbers. The full count remains available as `malformed`. `firstDuplicateLine` gives the first valid line with a replayed call ID, or `null` when none were skipped. `firstDuplicateOriginalLine` points to the retained call for that first replay, or `null` if there was no replay. When several calls share that line, use the one-based `firstDuplicateOriginalCall` with **Call position** to find the loop containing the retained call, if it belongs to a loop. The field is `null` when there are no duplicates. The OpenAI Responses sample has three skipped replays on line 4. The first one refers back to line 1.

When replacing tool call IDs in OpenAI, Codex, Claude Code or Anthropic logs, give each distinct ID a unique string and reuse it on replays. A single placeholder like `"redacted"` can hide unrelated calls. For Responses and Codex, LoopLens uses `call_id` first and falls back to `id`. MCP calls use `id`. If all applicable fields are absent or `null`, each call counts separately. Any other value must be a nonblank string or LoopLens skips the line.

In the viewer, open **Import details** and choose **Find the first duplicate’s original call** to jump to its loop. The shortcut uses the session file and keeps your filters.

When comparing two files, check the repeat rate to account for different session lengths. The rate divides repeated calls by all calls in each session. The browser and CLI display percentages. In JSON comparison output, each `repeatRate` is a fraction between 0 and 1. The `repeatDelta`, `tokenDelta` and `secondsDelta` fields subtract the baseline from the current session. If either timing estimate is unavailable, `secondsDelta` is null. Detailed comparisons also include `repeatRateDeltaPoints` in percentage points.

Relaxed mode ignores top-level descriptions, timeout, timeout_ms, yield_time_ms and outer whitespace in single-line command or cmd values. It can group intentional variations. Estimated tokens cover repeated serialized arguments at four UTF-16 units per token, rounded up per call. Estimated seconds sum the time from each preceding call to a repeat. Missing or reversed timestamps make that estimate unavailable. Both measures can include useful work.

</details>

## Catch regressions in CI

Set a budget for a new agent version. This command fails if its repeat rate exceeds the baseline by more than five percentage points.

```sh
node cli.js --strict --max-rate-increase=5 --json session.jsonl baseline.jsonl
```

| Exit | Meaning |
| --- | --- |
| 0 | Analysis succeeded within budget. |
| 1 | Check the arguments, file encoding or input format. |
| 2 | A budget was exceeded or required timing was unavailable. Read the report on stdout and the exceeded limits on stderr. |
| 3 | Strict mode found malformed records. The partial report is still available. |

<details>
<summary>Set budgets for repeat counts, estimated tokens or percentages</summary>

Use `--max-repeats=N` in CI to enforce a maximum repeat count for the current session. The CLI prints the report and returns status 2 when the repeat count exceeds the threshold. With a baseline, use `--max-repeat-increase=N` to allow at most N additional repeats in the current session. Use 0 to reject any increase. Input errors return status 1.

Use `--max-repeat-tokens=N` to cap estimated repeated argument tokens in the current session. The Claude Code sample passes at 19 and returns status 2 at 18. With a baseline, `--max-token-increase=N` permits up to N additional estimated repeated argument tokens. Use 0 to reject any increase.

For sessions of different lengths, use `--max-repeat-percent=N` with a whole percentage from 0 to 100. The current session passes at exactly N percent. For example, `node cli.js --max-repeat-percent=40 examples/claude-code.jsonl` passes with two repeats in five calls. Any exceeded budget returns status 2. The CLI lists exceeded limits on stderr and writes the report to stdout.

Compare a baseline’s repeat rate with `--max-rate-increase=N`, where N is a whole number of percentage points from 0 to 100. For example, `node cli.js --max-rate-increase=26 examples/codex.jsonl examples/claude-code.jsonl` returns status 2. Codex has two repeats in three calls and Claude Code has two in five, an increase of 26⅔ points. Set the limit to 27 to pass, or use 0 to reject any increase. The CLI compares the original call counts without rounding the displayed rate change. It accepts standard input in either file position.

Use `--require-timing` when you need a duration for every repeat. A missing or reversed interval in either input triggers exit 2. Sessions with zero repeats pass. Run `node cli.js --require-timing --loops examples/mixed-timing.jsonl` to locate the first gap on line 2.

Use `--strict` to detect incomplete reports. If either log contains malformed lines and both inputs can be analyzed, the CLI still prints the report and exits with status 3. For each affected input, stderr gives the first malformed line and a reason such as `Invalid JSON in tool arguments`. This takes priority over a repeat budget violation. Unreadable input, invalid UTF-8 or a log with no supported calls still returns status 1.

The synthetic Claude Code sample repeats two calls. This command prints a report and exits with status 2 because the budget allows one repeat.

```sh
node cli.js --max-repeats=1 --json examples/claude-code.jsonl
```

</details>

## Supported input formats

- **Claude Code** session JSONL from `~/.claude/projects/`, with assistant `tool_use` blocks.
- **Codex** session JSONL from `~/.codex/sessions/`, with `response_item` function calls, custom tool calls and local shell actions.
- **[GitHub Copilot SDK](https://github.com/github/copilot-sdk/blob/main/nodejs/src/generated/session-events.ts)** session events, one per JSONL line. LoopLens counts `tool.execution_start` with `data.toolCallId`, `data.toolName` and optional `data.arguments`. Keep `session.start`, `session.resume` and `user.message` events so separate sessions, resumed work and new prompts break sequences. Completion events do not add another call. Try the [synthetic Copilot session](examples/copilot-sdk.jsonl).
- **Copilot MCP** calls use `mcpConfigServerName` when available because legacy events can put the display name in `mcpServerName`. Keep `mcpToolName` to match tools across aliases. Download the [Copilot MCP sample from the guide](https://chaimaaaouloul.github.io/looplens/guide.html#copilot-mcp) and open it in the [live viewer](https://chaimaaaouloul.github.io/looplens/looplens.html). Search for `workspace.view` to find one repeat across two aliases. Shorten the search to `workspace` to see the logged alias `workspace_view` on line 2, pass 2.
- **Gemini CLI** headless JSONL from [`--output-format stream-json`](https://geminicli.com/docs/cli/headless/#streaming-json-output). Keep a nonblank string in `tool_id` for replay detection. If the ID is absent or `null`, a valid `timestamp` lets LoopLens count the call separately. A blank ID makes the line malformed even with a timestamp.
- **[OpenAI Responses](https://platform.openai.com/docs/api-reference/responses)** objects with function calls, custom tool calls, local shell actions, shell batches or MCP calls in the output array. MCP tools are grouped by server label and tool name. Save one response per line or one streaming event per line. LoopLens reads `response.output_item.done` and `response.completed` and deduplicates call IDs. Keep user messages or `response.create` events with user input between turns. Each `shell_call` counts once per ordered command list. Different environments stay separate. In the [shell sample](examples/openai-shell.jsonl), the third batch changes only the timeout, so near matching finds two repeats and exact matching finds one. The [stream sample](examples/openai-responses.jsonl) contains three calls plus a final response that repeats their IDs. It should report three calls and two repeats.
- **OpenAI MCP** calls with errors or incomplete status are skipped. A completed call needs a nonblank server label, tool name and a JSON argument object. A malformed call discards its entire line and breaks the sequence. In the [OpenAI MCP sample](examples/openai-mcp.jsonl), the failed read is skipped. The final snapshot replays the successful retry and adds one more read. Expect two calls, one repeat and one skipped duplicate.
- **OpenAI Realtime** streams use the OpenAI Responses parser. Keep `conversation.created` or `response.created` before output items to establish the conversation ID. When joining consecutive exports, preserve each conversation’s initial event so reused call IDs count separately. LoopLens reads completed calls from `response.done` snapshots too. If the log begins mid-response, keep the output items’ `response_id` and the final response’s matching `id` so replayed calls can be recognized. User messages in `response.create` under `response.input` or in conversation item events start a new turn. Echoes of the same user item ID count once per session. Keep each conversation’s events in order. Split concurrent streams into separate files before analysis because individual output-item events may lack a conversation ID. The [Realtime sample](examples/openai-realtime.jsonl) starts mid-response. The snapshot on line 2 replays the first read and adds a second. A new user turn on line 3 separates the third read, giving three calls and one repeat.
- **OpenAI Chat Completions** or **Anthropic Messages** with one message object per JSONL line. Keep user messages to mark prompt boundaries and use one conversation per file. Anthropic server tool invocations are counted separately from client tools with the same name. The [Anthropic Messages sample](examples/anthropic-messages.jsonl) reports four calls and two repeats.
- **Anthropic Messages and Claude Code** require a nonblank string in `name` on each `tool_use` and `server_tool_use` block. An invalid name discards the whole line and breaks the sequence. Try the [missing-name walkthrough](https://chaimaaaouloul.github.io/looplens/guide.html#anthropic-messages).
- **Anthropic MCP connector** logs use the same message format. Keep `server_name`, `name` and `input` on each [MCP tool use block](https://platform.claude.com/docs/en/agents-and-tools/mcp-connector#response-content-types). The [MCP sample](examples/anthropic-mcp.jsonl) has three calls and one repeat. Search for `workspace.read_file` to find the repeated read.
  Chat Completions accepts function tools with JSON arguments and custom tools with raw text input. You can also save one complete `chat.completion` response per line. LoopLens reads choices with `finish_reason` set to `tool_calls` or the legacy `function_call` and analyzes alternative choices independently.

  Keep the response `id` and each tool choice’s `index` stable across replays. In a response with multiple choices, explicit indexes for completed tool choices must be distinct nonnegative safe integers. An invalid or repeated index makes the whole line malformed. If an index is missing or null, keep that choice in the same array position. Compare the [mixed-index sample](examples/chat-choices.jsonl) with the [reordered replay](examples/chat-replay.jsonl).

  For alternative tool choices, use a nonblank string as the response `id`. A blank or non-string value invalidates the line. With a missing or null `id`, LoopLens treats each line as a separate response, even when the tool call IDs match.

Tool results can occur between calls in a repeated sequence.

### OpenAI Chat Completions example

Keep `function.name`, `custom.name` or the legacy `function_call.name` when exporting calls. If a name is missing, blank or a non-string value, LoopLens skips the entire line and starts a new sequence. Run with `--strict` to flag the first malformed line.

For example, save these lines as `openai-chat.jsonl` (using fictional paths):

```jsonl
{"role":"assistant","tool_calls":[{"id":"call_1","type":"function","function":{"name":"read","arguments":"{\"path\":\"src/example.js\"}"}}]}
{"role":"tool","tool_call_id":"call_1","content":"ok"}
{"role":"assistant","tool_calls":[{"id":"call_2","type":"function","function":{"name":"read","arguments":"{\"path\":\"src/example.js\"}"}}]}
```

Then run the CLI:

```sh
node cli.js openai-chat.jsonl
```

The session summary should include this line.

```text
session: 2 calls, 1 loop, 1 repeat, ~7 argument tokens, time unavailable, 0 malformed lines
```

## Preview or host the website

Run the site build with Node.js 22 or later. It needs no dependencies.

```sh
npm run build:site
```

Open **site-dist/index.html** locally to preview the English site, or upload the contents of **site-dist/** to a static host such as GitHub Pages or Cloudflare Pages. Use **site-dist/** as the publish directory and **npm run build:site** as the build command if the host builds from the repository. All local links are relative, so the site works under a project path such as **/looplens/**.

The generated directory contains the English and French pages, screenshots and the standalone interactive demo. The browser performs the file analysis locally.

For a public deployment, set `LOOPLENS_SITE_URL` to the full site address, including its project path if any. The build adds canonical and social URLs for that address. It also uses the hosted preview images and absolute language alternates.

## Contribute

A small synthetic example can help reproduce something LoopLens misses. See the [contributor guide](CONTRIBUTING.md) for starter tasks and test commands, or [report an issue](https://github.com/ChaimaaAouloul/looplens/issues/new/choose).

LoopLens is [MIT licensed](LICENSE).
