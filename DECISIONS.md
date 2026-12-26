# Engineering decisions

## 2026-12-24

- Work directly on main after local checks per the requested workflow. Count commits after ba03eea separately from the original project.
- Use generated fixtures with invented identifiers and commands. Never include personal session data in tests or screenshots.
- Browser tooling is development-only. The runtime must work from disk without fetching assets.

- Stream decoded JSONL and cap browser imports at 256 MiB. Memory still scales with retained tool arguments and the longest line. Limit rendered loop buttons to 100 until pagination is in place.

- Approximate matches ignore top-level descriptions, timeout controls and surrounding whitespace on single-line commands. Preserve whitespace in multiline commands because trailing spaces can change a heredoc delimiter. Preserve paths, edits and flags. Keep exact matching as default.
- Estimate repeated argument tokens as serialized UTF-16 length divided by four, rounded up per call. Estimate elapsed time from adjacent call timestamps leading into repeats. Return unavailable on missing or reversed intervals. These proxies include intentional retries and waiting.
- Pin CI to Ubuntu 24.04 because Playwright 1.56.1 rejects the 26.04 runner during browser installation.

- Reuse signature keys in a rolling 12-call window because the detector only compares calls separated by at most 12 positions. Calls still retain display targets for searching.

- Read streams via getReader because the tested WebKit build lacks stream async iteration. Yield to input events during long reads. Playwright WebKit blocks local file navigation in offline mode, so its tests block HTTP and HTTPS explicitly.

- Run lint, Node tests and build before provisioning CI browsers. A browser installation stalled for over seven minutes on a hosted runner. Bound each setup attempt to three minutes and retry once, keeping the ten-minute job limit.

- Ship independent English and French site pages. Their language links work without JavaScript or browser storage. The French demo uses an explicit fragment so a standalone install opens in English by default.

## 2026-12-25

- Reject invalid UTF-8 when importing files. Substituting replacement characters could combine distinct arguments into a false repeat. Keep the previous session visible on a decoding error.

- Use the official Playwright Ubuntu 24.04 image matching the pinned test package in CI. A timed-out dependency install left apt holding the package lock during the retry. The image supplies the browsers and their system libraries together.

- For OpenAI Responses, use conversation IDs as boundaries and call IDs for deduplication. Distinguish tool namespaces and call types. Ignore incomplete items. Response creation times describe an entire response, so only explicit event timestamps contribute to interval estimates.
- Use canonical argument text for labels when the parser finds no path, command or pattern. This keeps exact-match labels identical across passes even when JSON keys arrive in different orders.

- Compare complete retry metadata within near matches, then truncate only its visual preview. A first-pass signature can expire after 12 intervening calls. Retaining retry fields adds memory proportional to descriptions and whitespace-sensitive commands.

- Set the maximum argument depth to 128 edges from the input root. Use the same malformed-line recovery path across engines instead of depending on each runtime’s stack limit.

- Treat malformed JSON inside encoded function arguments as a malformed event. Raw custom tool input remains text. This keeps broken arguments from matching a valid JSON string with the same characters.

- Read OpenAI Chat completion choices ending with `tool_calls`. When a response contains multiple choices, treat each as an independent sequence because the caller can select any alternative.

- Use status 2 for a CLI repeat-budget violation and still emit the requested report. Keep status 1 for invalid inputs so CI can distinguish a measurement from a failure to load the logs.

- Keep OpenAI Responses turn boundaries tied to user input and explicit conversation IDs. A new response ID may continue the same turn after tool output. Ordered streams remain supported. The README asks users to split concurrent streams into separate files until individual events carry stream attribution.

- Treat malformed completed local shell actions as malformed JSONL records, including in a Responses snapshot with several calls. Roll back every call and ID from that line so a corrected snapshot can be imported. Continue ignoring failed and in-progress actions.

- Express the repeat-rate budget as an integer percentage from 0 to 100. Compare counts by cross multiplication before display rounding. Equality passes, and the budget applies only to the current session.

- Count each newline-terminated JSONL line plus any final unterminated text. Whitespace-only rows count as blank. Count duplicate tool IDs only on successfully parsed lines, excluding the entire contents of malformed snapshots.

- Look up physical lines within the current matching mode and filters. Include all lines in a loop’s source range. If several loops span the requested line, select the one that starts earliest in the session, even when the list is sorted differently.

- Treat explicit user messages in Realtime response input and conversation item creation as turn boundaries. References alone carry no role, so keep them in the current turn alongside tool results.

- Report every failed CLI limit in a stable order on stderr. Keep stdout suitable for pipelines and omit paths and tool inputs from diagnostics. Strict failures take priority because skipped rows can affect budget calculations.

- Count Copilot SDK execution starts, including attempts whose outcome is unknown. A completion or an assistant request can describe the same operation. Keep the SDK’s JSON arguments as supplied, including plain strings and omitted values. Require the call ID and tool name specified by the SDK.

- Treat null Copilot agent and MCP identifiers as absent. Reject blank or non-string effective identifiers before deduplication so a corrected replay can still supply the call.

- Apply partial-stream recovery to Responses and Realtime when the snapshot supplies the first conversation ID and matches the pending response ID. A different response starts a fresh sequence.

- Count a zero-second gap as a measured interval. Keep the broad unavailable-time filter for every incomplete loop and offer separate choices for partial coverage and zero measured intervals.

- Chromium opens local JSONL links as documents because separate file URLs have opaque origins. Embed the small synthetic samples at build time and use data URLs for downloads from disk. Hosted guides and browsers with scripting disabled keep ordinary relative file links.
