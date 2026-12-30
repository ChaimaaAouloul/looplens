# Changelog

## 0.17.0 — 2026-12-30

Download **looplens.html** for the standalone viewer or extract **looplens-site.zip** and open **index.html** for the viewer, bilingual guides and 19 synthetic logs. In either guide, choose a sample in the index and press Enter on the focused download. Press Escape to return to its index entry.

### Find a Copilot call by its logged name

Import **copilot-mcp.jsonl** and search for `workspace_view`. The loop details show the matching alias on line 2, pass 2. Searching for `legacy_view` finds the same loop through its first pass. The third call uses another server, so the three calls yield one repeat. LoopLens now caches aliases for long exact loops and reuses that search in near mode when there is no retry metadata.

### Follow a replay across reordered Chat choices

Import **chat-replay.jsonl**. Both loops start on line 1. Line 2 reverses the choices and replays four calls. Open **Import details** and choose **Find the first duplicate’s original call** to focus calls 3–4. The four retained calls yield two repeats.

LoopLens now flags malformed tool names and IDs that could hide calls or create false repeats. For alternative Chat choices, keep the response ID and choice indexes stable. The guides show how to recover from an invalid index and how anonymous responses affect counts.

Run both examples from the extracted source archive with Node.js 22 or later.

```sh
node cli.js --loops examples/copilot-mcp.jsonl
node cli.js --loops examples/chat-replay.jsonl
```

## 0.16.0 — 2026-12-29

Download **looplens.html** for the standalone viewer. For both guides, the viewer and 16 synthetic logs, extract **looplens-site.zip** and open **index.html**.

### Compare MCP calls across servers

LoopLens now reads Anthropic `mcp_tool_use` blocks. Keep `server_name` in Anthropic messages and `server_label` in OpenAI Responses. In the Anthropic MCP sample, search for `workspace.read_file`. Two reads use that server and a third uses `archive`, so the three calls yield one repeat.

### Trace a successful retry

Open the OpenAI MCP sample and expand **Import details**. The first read fails. The snapshot on line 3 replays the successful retry on line 2 and adds another read. Expect two calls, one repeat and one skipped duplicate. Use the shortcut to focus the loop containing call 1.

Malformed completed OpenAI MCP calls now break the sequence, preventing false repeats. Following a French viewer link in an open session preserves the imported file and replay details.

Run both examples from the extracted source archive with Node.js 22 or later.

```sh
node cli.js --loops examples/anthropic-mcp.jsonl
node cli.js --loops examples/openai-mcp.jsonl
```

## 0.15.0 — 2026-12-29

Download **looplens.html** for the standalone viewer. For the viewer, both guides and 14 synthetic logs, extract **looplens-site.zip** and open **index.html**.

### Inspect loops from the keyboard

In the demo, search for `router`. Press **Enter** to focus the selected loop and **Enter** again to read the repeated sequence. Press **Escape** to return to the same loop with your search intact. The embedded demo now scrolls into view when you tab into it.

Follow the [English walkthrough](https://chaimaaaouloul.github.io/looplens/guide.html#keyboard) or [guide français](https://chaimaaaouloul.github.io/looplens/guide-fr.html#keyboard).

### Keep OpenAI Realtime conversations separate

Keep `conversation.created` when joining sequential exports. LoopLens now uses the conversation ID immediately, so a reused call ID in a new conversation counts as a new call. Save simultaneous streams in separate files.

Try the new Realtime sample in the viewer or run this command from the extracted source archive with Node.js 22 or later.

```sh
node cli.js --loops examples/openai-realtime.jsonl
```

The snapshot on line 2 replays the first call and adds another read. The user message on line 3 starts a new turn. Expect three calls, one repeat and one skipped duplicate.

## 0.14.0 — 2026-12-29

Download **looplens.html** for the offline viewer. For both guides and all 13 sample logs, extract **looplens-site.zip** and open **index.html**. To run the CLI example, extract the source archive and use Node.js 22 or later.

### Find the original call behind a replay

Open `examples/openai-responses.jsonl` in the viewer. Expand **Import details** and choose **Find the first duplicate’s original call**. The replay on line 4 takes you to the loop covering calls 1–3. The shortcut uses the current session even when you load a baseline.

```sh
node cli.js --loops examples/openai-responses.jsonl examples/openai-shell.jsonl
```

Check `diagnostics.firstDuplicateOriginalCall` in each report. The session returns 1 and the baseline returns `null`. This one-based position distinguishes calls that share a line. Enter it under **Call position** to select the corresponding loop.

### Find retries across passes

If only a near match covers a requested call or line, the viewer suggests **Include near matches**. Search now finds quoted text and Windows paths in retry descriptions. Sessions without retry metadata reuse exact results for faster lookup while each mode remembers its own selection.

### Recover from malformed stream events

LoopLens now discards pending IDs from malformed OpenAI Responses output events. A later snapshot can retain valid calls and trace replays back to earlier valid events.

[English guide](https://chaimaaaouloul.github.io/looplens/guide.html#cli) · [Guide en français](https://chaimaaaouloul.github.io/looplens/guide-fr.html#cli)

## 0.13.0 — 2026-12-28

Download **looplens.html** to analyze a session offline. For both guides and all 13 synthetic logs, extract **looplens-site.zip** and open **index.html**. The CLI is in the source archive and runs on Node.js 22 or later.

### Compare OpenAI Responses shell retries

Each `shell_call` command batch counts as one call. Exact and near matching keep batches from different execution environments separate. Open `openai-shell.jsonl` and paste `npm test -- "router tests"` into search. Exact matching finds one repeat. Near matching finds two because it ignores the changed timeout.

### Trace a replay to its original call

```sh
node cli.js examples/openai-responses.jsonl examples/openai-shell.jsonl
```

The CLI reports three skipped duplicate calls in the session. The first replay is on line 4 and its retained call is on line 1. The baseline has no skipped duplicates. Open **Import details** in the viewer for the same line numbers, or add `--loops` to the command for `firstDuplicateLine` and `firstDuplicateOriginalLine` in JSON.

### Keep your place when switching languages

The landing pages and guides keep the active section and focus its heading after a language switch. In the viewer, press **Enter** in search to focus the selected loop. Press **Ctrl+/** or **Command+/** to return to search.

[English guide](https://chaimaaaouloul.github.io/looplens/guide.html) · [Guide en français](https://chaimaaaouloul.github.io/looplens/guide-fr.html)

## 0.12.0 — 2026-12-27

Download **looplens.html** for the offline viewer. For both guides and all 12 synthetic logs, extract **looplens-site.zip** and open **index.html**. The CLI is in the source archive.

### Jump from a report to a specific call

Several loops can share one JSONL line. Choose **Call position**, enter the one-based number from the report and select **Find loop**. The viewer follows your filters and sort order across pages. Choose **Source line** to search by physical line.

### Check timing in CI

From the extracted source directory, run this example with Node.js 22 or later.

```sh
node cli.js --require-timing --loops examples/multi-step.jsonl
```

The sample has no timestamps. The command exits with code 2 and prints a JSON report. Open the same sample in the viewer and look up call 3. It’s the first untimed repeat on line 5. Detailed reports include `firstUntimedRepeatCall` and `firstUntimedRepeatLine` for each file and loop.

With a baseline, `--require-timing` checks both files. Open **Import details** to see how many repeat intervals were measured and which file has missing or reversed timestamps. A file with zero repeats passes this check.

### Find the right command

Run `node cli.js --help` for examples, exit codes and separate lists of session limits and baseline checks. Put `--` before paths that begin with two hyphens.

## 0.11.0 — 2026-12-26

Download **looplens.html** to analyze a session offline. For the bilingual website and 12 synthetic logs, extract **looplens-site.zip** and open **index.html**.

### Find the first repeat with missing or reversed timing

Choose **Jump to first loop with untimed repeats** to move across pages in your current sort order. The viewer respects your filters and shows the affected source line. Check that call and the preceding call.

```sh
node cli.js examples/mixed-timing.jsonl examples/openai-chat.jsonl
```

The first untimed repeat is on line 2 in the session and line 3 in the baseline. Detailed JSON includes `firstUntimedRepeatLine` for each file and loop. Impossible ISO dates such as February 30 now leave the duration unavailable while keeping the calls.

### See retries that exact matching misses

Open the near-match sample and choose **Show near matches**. The timeout changes from 1,000 to 5,000 milliseconds. The viewer offers this shortcut when exact mode finds no repeats and near mode finds a loop. Switching updates both files in a comparison.

### Print the full sequence

The print layout expands the selected loop to show all 12 possible steps and uses dark tool names on white paper.

[English guide](https://chaimaaaouloul.github.io/looplens/guide.html) · [Guide en français](https://chaimaaaouloul.github.io/looplens/guide-fr.html)

## 0.10.0 — 2026-12-26

### See which repeats lack timing

Filter for loops with partial timing or no measured intervals. The filtered totals show how many intervals you can measure across all matching pages. The CLI prints the causes for each file.

```sh
node cli.js examples/mixed-timing.jsonl examples/reversed-time.jsonl
```

The current session has three untimed repeats out of four. The baseline has one out of three. A missing or reversed timestamp prevents a complete duration estimate, so the time delta is unavailable. The repeat count still increases by one.

### Try twelve synthetic logs offline

Download **looplens.html** for the standalone viewer or extract **looplens-site.zip** and open **index.html** for the bilingual website. Both guides now save samples from disk without navigating away. The landing page and guides wrap enlarged text on narrow screens.

[English demo](https://chaimaaaouloul.github.io/looplens/#demo) · [Démo en français](https://chaimaaaouloul.github.io/looplens/fr.html#demo)

### Community contributions

- @RealAkhlys supplied the OpenAI Chat Completions example in #3. Download it from either guide and inspect the repeated file read on line 3.
- @haseemajaz fixed singular labels for a single repeated call in English and French in #4.

## 0.9.0 — 2026-12-25

### Analyze GitHub Copilot SDK session events

Import a JSONL file containing Copilot tool execution starts. LoopLens keeps agents and sessions separate and recognizes MCP tools by their configured server. The synthetic sample in both guides shows how a user message ends a run of repeated calls.

### Check repeated argument tokens in CI

```sh
node cli.js --json --max-repeat-tokens=19 --max-token-increase=1 examples/claude-code.jsonl examples/codex.jsonl
```

The examples estimate 19 repeated argument tokens in the current file and 18 in the baseline. Lower either allowance to get exit code 2 with the exceeded budget on stderr.

### Inspect timing coverage and filtered results

Filter loops by timing availability and minimum repeat tokens. Filter totals sum repeats and estimated argument tokens across all result pages. Compare the number of measurable repeat intervals for the current and baseline files. Sort imported loops by their source-line span.

Realtime logs can now reconcile a completed snapshot with earlier output items when their response IDs match, even if the capture starts midway through the first response.

Download **looplens.html** for the offline viewer or **looplens-site.zip** for the bilingual site and 11 synthetic sessions. The source archives include the CLI.

## 0.8.0 — 2026-12-25

### Jump from a loop to the original log

Enter a JSONL line number in **Source line** and choose **Find loop**. The viewer selects the earliest matching loop, even across pages. Open **Import details** to check blank lines, skipped duplicate calls, timestamp coverage and up to 20 malformed line numbers.

### Inspect recording gaps

The new reversed-time sample has two loops. Only one of the first loop’s two repeat intervals is measurable. The second loop still shows 1 min 15.25 s. Detailed JSON includes timing issues, measured interval counts and the first repeated line. The malformed recovery sample shows how processing resumes after a broken line.

### Catch repeat-rate regressions in CI

Run this comparison from the source directory. The repeat rate increases from 40% to 66⅔%, so a 26-point budget returns exit code 2. A 27-point budget passes.

```sh
node cli.js --max-rate-increase=26 examples/codex.jsonl examples/claude-code.jsonl
```

Realtime user messages inside response requests now separate turns. The viewer also remembers the selected loop independently for exact and near matches.

Download **looplens.html** for the offline viewer or **looplens-site.zip** for the bilingual website with nine synthetic logs. The source archives include the CLI.

## 0.7.0 — 2026-12-25

### Inspect multi-step loops and changed retries

- Choose **One step** to isolate single-call retries or **Multiple steps** to find repeated sequences. Sort by passes or steps per pass.
- Enable **Include near matches** and **Changed arguments only** to find retries that differ from the first pass. Detailed JSON records exact and changed counts, source formats and loop widths without tool names or arguments.
- Try the new multi-step sample in either guide. Interleaved tool results leave four calls in one two-step loop.

### Set a repeat-rate budget

From the source directory, run the following command. The sample passes at exactly 40% with two repeats in five calls. Lower the limit to 39 for exit code 2.

```sh
node cli.js --max-repeat-percent=40 examples/claude-code.jsonl
```

Plain reports show the matching mode, widest pattern and rate change in percentage points for comparisons.

### Import incomplete logs

Malformed Gemini names, invalid custom tool inputs and broken local shell actions now interrupt sequences and count toward strict status. User text mixed with Claude tool results starts a new turn.

Download **looplens.html** for the offline viewer or **looplens-site.zip** for the bilingual site with seven synthetic logs. The source archives include the CLI.

## 0.6.0 — 2026-12-25

### Catch repeat regressions in CI

- Set a limit with `--max-repeats=N` or compare against a baseline with `--max-repeat-increase=N`. Exceeding either budget prints the report and returns status 2.
- Use `--strict` to return status 3 when a usable log has malformed records. Input errors still return status 1.
- Try this example from the source directory. Both synthetic logs have two repeats, so the comparison passes.

```sh
node cli.js --json --strict --max-repeat-increase=0 examples/claude-code.jsonl examples/codex.jsonl
```

### Compare sessions offline

- See the repeat-rate change in percentage points and the estimated share of argument tokens spent on repeats. Detailed JSON also includes tool category totals and detected formats.
- Detect Anthropic server tools and skip incomplete Gemini invocations. The near-match tutorial shows a command retried with a longer timeout.
- Focus search with Ctrl+/ or Command+/ and clear its text with Escape. The timeline legend and its screen reader description follow the zoomed range.

Download **looplens.html** for the offline viewer or **looplens-site.zip** for the bilingual site with six synthetic logs. The CLI is included in the source archives.

## 0.5.0 — 2026-12-25

### Find expensive loops in the original log

- Sort by estimated repeated argument tokens and select a loop to see its JSONL line range.
- Choose **Save loops JSON** or use `--loops` to export inclusive source lines, matching mode and estimates for both sessions. The report excludes filenames, tool names and arguments.
- Read the repeat percentage directly in single-session CLI output.
- Filter by minimum repeated calls, starting after the original pass. Token- and time-sorted lists show each loop’s estimate.

### Import more tool calls

- Read OpenAI Chat completion envelopes, custom tools and legacy function calls. Alternative choices have independent call IDs and loop sequences.
- Analyze local shell actions in Codex and OpenAI Responses logs. Responses MCP tools keep their server labels.
- Skip malformed encoded arguments and numeric overflow without losing valid retries. File-read failures use localized messages that omit local paths.

### Inspect and compare offline

- Jump to the first or last filtered loop across pages with Ctrl+Home or Ctrl+End. Screen readers announce source lines for imported loops.
- Keep expanded retry details when switching language or retaining a loop while filtering. Search finds canonically equivalent Unicode spellings while detection compares logged paths as written.
- Distinguish baseline errors and cancellations in English and French. The website FAQs link directly to all five synthetic downloads.

## 0.4.0 — 2026-12-25

Download **looplens.html** to analyze a session offline or extract **looplens-site.zip** to open the bilingual website and guides.

### Compare repeated work

- See the repeat rate for one session or compare two sessions by repeated calls, estimated argument tokens and elapsed intervals. Each change subtracts the baseline from the current session.
- Choose **Save JSON** for the same aggregate output as the CLI’s `--json` option. Use `--loops` in the CLI to include call positions and estimates without tool names or arguments.
- Export a PNG with the matching mode and category key. It covers the current session even while zoomed or filtered.

### Import and inspect logs

- Read OpenAI Responses objects and completed stream events. Try the synthetic OpenAI Responses and Anthropic Messages examples in either guide.
- Locate the first malformed line and recover from invalid UTF-8 without losing the displayed session.
- Search retry descriptions, move between result pages with the keyboard and inspect the timeline in high-contrast mode.
- Cancel a pending read immediately and keep the current import running when clearing a baseline.

## 0.3.0 — 2026-12-25

Download **looplens.html** for offline analysis. Extract **looplens-site.zip** and open **index.html** for the bilingual website, guides and demo.

### Website and demo

- Explore the bilingual website, interactive sample, desktop and mobile screenshots, FAQ and first-run guide.
- Build the complete static website with `npm run build:site`. The generated directory includes the offline analyzer.
- Use the French site’s demo links to start the analyzer in French.

### Supported logs

- Import Gemini CLI headless logs saved with `--output-format stream-json`.

### Loop inspection

- Zoom the timeline to the selected loop, then use the arrow keys in the loop list to inspect the next sequence.
- Sort by repeated calls or elapsed time and inspect estimated argument tokens and time for each loop.
- Compare repeat rates across sessions of different lengths in the app or CLI.
- Find file paths with either Windows or POSIX separators.
- Track import progress in bytes. Invalid UTF-8 now produces a clear error and preserves the previous session.

### Verification

- Chromium, Firefox and WebKit check localized navigation, accessible markup and importing a file in the embedded demo without network requests.

## 0.2.0 — 2026-12-24

Download **looplens.html** and open it locally. Your session stays in the browser.

- Inspect changes to retry metadata between near-matching passes. Expand **Changed arguments** in the selected loop.
- Cancel an import or return to the demo with **Clear private data**. This drops the loaded sessions, baseline and search from the app.
- Keep the current search and both files’ malformed-line warnings when changing language or matching mode.
- Avoid repeatedly scanning large JSONL records split across input chunks.

The browser suite checks Chromium, Firefox and WebKit. It now includes accessibility checks in both themes and a generated log larger than 32 MiB compared against the CLI.

## 0.1.1 — 2026-12-24

Download **looplens.html** and open it in your browser. Choose **Open JSONL** to analyze your own session or explore the built-in demo.

- Fixed imports in WebKit browsers that lack async iteration on readable streams.
- Restored tool identifiers after malformed multi-call events so valid retries are counted.
- Reduced memory use for long sessions and bounded timeline drawing to available pixels.
- Added Up, Down, Home and End keyboard navigation in the loop list.

## 0.1.0 — 2026-12-24

First public release. Download the standalone HTML attachment from Releases and open it locally. The built-in session contains 80 synthetic calls.

- Inspect repeated tool sequences from Claude Code, Codex, OpenAI Chat and Anthropic Messages JSONL.
- Compare a session with a baseline, search by target and filter by tool type. Exact matching is the default. Near matching ignores selected metadata.
- Estimate the argument tokens and elapsed intervals associated with repeated calls. Polling and retries can be intentional.
- Switch between English and French or dark and light themes. Save aggregate counts and a category timeline as a PNG.
- Run the CLI on files or standard input with Node 22+. Use the source archive for the CLI.

### Limits

The browser accepts files up to 256 MiB. Memory depends on retained tool arguments and the longest line. LoopLens detects adjacent sequences up to 12 calls wide. Displayed details may contain private commands. The PNG omits those details.
