# LoopLens roadmap

Work from the first open item. Track partial milestones and blockers in PROGRESS.md.

- [x] Reliability — isolate sessions and prompts, stream large inputs, bound rendering, exercise malformed and realistic synthetic traces, validate downloaded PNG pixels offline.
- [x] CI — lint, test and run real browser checks for every push.
- [x] Analysis engine — near matches, estimates, CLI comparison, OpenAI Chat and Anthropic Messages.
- [x] Analysis UI — expose estimates, near matches, comparison, filters and search.
- [x] Interface — responsive navigation, keyboard operation, contrast, light and dark themes.
- [x] Localization — English default and French switch, including dynamic states.
- [x] Documentation — English quick start, demo GIF, screenshots and GitHub rendering checks.
- [x] Community — templates, first issues, changelog and tagged release. Description and topics verified on GitHub.
- [x] Launch — five local drafts for owner review.
- [x] Validate downloaded release, CLI and offline behavior against generated large traces.
- [x] Bound parser memory for huge tool arguments and handle line-level rollback.
- [x] Improve responsiveness and input cancellation for high call counts.
- [x] Cross-browser compatibility and keyboard navigation checks.
- [x] Ship a tested WebKit-compatible patch release.
- [x] Verify parser behavior with generated reference cases and mixed input formats.
- [x] Test keyboard focus and contrast with automated accessibility checks.
- [x] Preserve filters and warnings when switching language or matching mode.
- [x] Show variable arguments for near matches so users can inspect differences.
- [x] Give users a way to cancel imports and clear private data.
- [x] Check large generated inputs and output parity across CLI and app.
- [x] Reconcile test, commit and star counts for the 0.2.0 milestone.

## Active website and product improvements

- [x] Add the landing page hero with app and download entry points.
- [x] Explain features and the inspection workflow on the landing page.
- [x] Embed the actual offline demo with a full-screen link and mobile layout.
- [x] Document input locations, privacy and estimates in a landing FAQ.
- [x] Show expandable desktop and mobile screenshots on the landing page.
- [x] Add a first-run guide and CLI reference on the site.
- [x] Translate landing navigation, sections and docs to French.
- [x] Add search and social metadata and verify the preview asset.
- [x] Build a portable static hosting directory and document free hosting setup.
- [x] Test website navigation, localization, responsive layout and offline demo in CI.
- [x] Align homepage, README, release and issue titles with the first-run workflow.
- [x] Provide sample Claude Code and Codex files for first-time users.
- [x] Detect Gemini CLI calls in documented streaming JSON exports.
- [x] Match Windows and POSIX path separators in search while preserving original arguments.
- [x] Add a selected loop zoom view with keyboard navigation.
- [x] Display per-loop token and time estimates with availability status.
- [x] Let users sort loop results by repeats, time or call position.
- [x] Add accessible import progress and cancellation feedback.
- [x] Improve comparison with repeat rates when file sizes differ.
- [x] Reuse loop estimates across sorts and limit category filters to one pass.
- [x] Verify offline demos and documentation under a project URL subpath.
- [x] Add regression coverage for cancellation at end-of-input and corrupt UTF-8.
- [x] Audit deep nesting and long tool fields for bounded display.
- [x] Add release asset checks that fail when the portable HTML drifts.
- [x] Check all internal documentation links before release.

## Next product improvements

- [x] Publish the bilingual demo and analyzer as version 0.3.0 after three-engine checks.
- [x] Distinguish filtered-out loops from sessions with no repeats.
- [x] Provide a one-click way to reset the current search and category.
- [x] Keep the selected result visible after sorting a long list.
- [x] Support Page Up and Page Down across result pages with keyboard focus.
- [x] Avoid losing focus when the next or previous page button becomes disabled.
- [x] Announce filtered result counts without reading the entire list.
- [x] Show the active matching mode on exported summaries.
- [x] Add a category key to the exported timeline in both languages.
- [x] Preserve full-session export scope when zoomed and test pixel parity.
- [x] Explain sorting, zoom and rate comparisons in both website guides.
- [x] Run axe against the guide pages and check small-screen code blocks.
- [x] Document UTF-8 troubleshooting and malformed-line recovery.
- [x] Identify UTF-16 and UTF-32 byte order marks across stream boundaries and suggest saving a UTF-8 copy in the CLI and bilingual viewer.
- [x] Verify both byte orders in the extracted viewer for session and baseline replacements, including keyboard recovery in English and French.
- [x] Walk through converting a marked Codex sample and verifying three calls after a keyboard retry in both guides.
- [x] Recognize gzip headers across chunks and direct users to extract JSONL locally in the CLI and bilingual viewer.
- [x] Explain how to select a single JSONL file when opening a ZIP archive and verify that rejected archives preserve comparisons offline.
- [x] Recognize an empty ZIP and suggest recovering the original JSONL or exporting again in the CLI and bilingual viewer.
- [x] Show how to stream gzip logs into the CLI in Bash and surface decompression failures even when the parser produces a report.
- [x] Explain the JSONL layout for top-level JSON arrays and isolated array brackets in the CLI and bilingual viewer.
- [x] Give both guides a two-line JSONL example that keeps nested tool arrays intact and produces one repeat.
- [x] Identify a quoted event at the top level of a JSONL line and preserve legitimate string arguments on retry.
- [x] Verify that each packaged guide’s displayed example recovers two calls and one repeat after array and quoted-event errors.
- [x] Recognize event and data fields from server-sent events and explain how to export complete JSON objects in the CLI and bilingual viewer.
- [x] Document multiline SSE data assembly, completion markers and call ID preservation beside both Responses samples.
- [x] Verify baseline retention after an SSE error and compare both saved reports with the CLI after retrying with Responses JSONL.
- [x] Reject blank and non-string Responses and Codex tool statuses before they can suppress a completed call with the same ID.
- [x] Break repeat sequences at missing or untyped Responses output items and roll back earlier calls from the malformed snapshot.
- [x] Require an output array in Responses and Realtime snapshots so malformed completions interrupt repeats while empty arrays remain valid.
- [x] Verify offline keyboard lookup traces a replay to the corrected Responses snapshot after an earlier partially valid snapshot was discarded.
- [x] Walk through repairing a Responses snapshot in both guides and explain why the duplicate count doubles while the repeat count stays at two.
- [x] Give the replay lookup button a localized screen reader description with the duplicate line, original line and call position that updates after repairs.
- [x] Verify the offline lookup description, keyboard focus and repeat count after reopening the repaired snapshot under the same filename in both languages.
- [x] Announce the selected session line and error on Explain line as users move between skipped lines, switch languages or load a baseline.
- [x] Return keyboard focus to the selected skipped line with Escape after Explain line, keeping manual lookups in the input after editing.
- [x] Return to the duplicate lookup button with Escape when the original call has no loop or filters hide its loop, preserving the search.
- [x] Verify both offline languages preserve a search after a blocked Chat replay lookup and reach the right file on the shared line after clearing it.
- [x] Show how Escape preserves or clears a search depending on keyboard focus in both guides’ reordered Chat example.
- [x] Verify bilingual offline guidance as a shell replay moves from exact matching to a filtered near match and finally to a visible loop.
- [x] Enable near matching and retry a line or call lookup in one step, focusing the requested loop or preserving filters and explaining the remaining obstacle.
- [x] Clear filters and retry a hidden line or call lookup in one step while keeping the sort order and matching mode.
- [x] Follow a source lookup on the first duplicate line to its original call when no loop spans that line, preserving search and matching mode.
- [x] Identify the requested line or call number in lookup feedback and both recovery buttons’ accessible descriptions as filters and language change.
- [x] Explain why the first replay’s original call can fall outside every loop, including when other calls share its source line.
- [x] Verify offline that reopening the same filename after correcting a reused ID removes the replay explanation and makes call 2 reachable in both languages.
- [x] Teach readers to distinguish a reused call ID from a genuine stream replay using the first two Responses events in both guides.
- [x] Walk through a shell replay hidden by both the timeout difference and an active search in English and French.
- [x] Distinguish a file ending mid-character from invalid UTF-8 inside the stream and suggest a complete export in the CLI and bilingual viewer.
- [x] Link UTF-8 import errors directly to keyboard-accessible instructions for re-exporting or converting a local copy in both languages.
- [x] Return from UTF-8 recovery instructions to the affected file selector with Escape and hide the shortcut when the error clears.
- [x] Verify the extracted viewer preserves the comparison through both UTF-8 failures and recovers a repeated Unicode path on retry in both languages.
- [x] Show the first malformed line number without exposing its contents.
- [x] Distinguish multiple input sources in the viewer’s session title.
- [x] Parse OpenAI Responses output arrays with synthetic function calls.
- [x] Support OpenAI Responses completed output-item events without counting deltas.
- [x] Add a downloadable Gemini CLI example with a prompt boundary.
- [x] Explain standard input and comparison flags in CLI help.
- [x] Support CLI filenames beginning with dashes via the option terminator.
- [x] Offer per-loop CLI JSON with positions and estimates but no arguments.
- [x] Cache near-match detection when switching languages on large inputs.
- [x] Test replacement imports while another read is pending.
- [x] Check canonical and alternate language URLs in a configured static build.

## Inspection and comparison audit

- [x] Keep loop search usable at tablet widths and when French labels are longer.
- [x] Avoid displaying a fraction with a zero denominator for empty results.
- [x] Make keyboard controls discoverable in the viewer.
- [x] Make scrolling long sequences possible without a pointing device.
- [x] Keep the current loop when a changed filter still includes it.
- [x] Avoid reporting unchanged retries as edits beyond the 12-call comparison window.
- [x] Indicate truncation on long retry metadata.
- [x] Make near-match descriptions searchable alongside paths and commands.
- [x] Bound argument nesting consistently across browser engines.
- [x] Distinguish missing tool input from an explicit JSON null.
- [x] Reject ambiguous multi-file drops with localized recovery instructions.
- [x] Stop pending session or comparison reads on a multi-file drop so late results cannot replace the displayed data after rejection.
- [x] Tell users which import a rejected drop cancelled in English and French, and clear the notice on a subsequent idle drop.
- [x] Show how to import API log formats in the offline viewer.
- [x] Add an OpenAI Responses example with final-event deduplication.
- [x] Include OpenAI Responses in both website guides.
- [x] Clarify the PNG contents in the app and guides.
- [x] Add keyboard links to skip directly to results on mobile.
- [x] Keep light-theme comparison controls legible when hovered.
- [x] Show repeat rate for a single session in the browser.
- [x] Compare estimated token usage for current and baseline repeats.
- [x] Compare elapsed intervals only when both sessions have valid timing.
- [x] Provide a JSON summary download matching CLI aggregate output.
- [x] Exercise the static website directly from disk in a fresh directory.
- [x] Preserve the existing site when a build fails on a missing input.
- [x] Package the website ZIP with a reproducible local release command.

## Parser and viewer audit

- [x] Distinguish Codex custom calls from function calls with the same name and input.
- [x] Detect Claude prompt records containing image-only or document-only input.
- [x] Preserve outer whitespace in multiline shell commands, where trailing spaces can change a heredoc terminator.
- [x] Treat user input embedded in OpenAI Responses request records as a prompt boundary.
- [x] Accept timestamped Gemini CLI tool calls that omit an ID, and deduplicate the IDs that are present.
- [x] Include the input role when reporting CLI errors so users can identify a broken baseline.
- [x] Test CLI exit status for a missing path and a directory passed as input.
- [x] Explain how to prepare synthetic API response JSONL for a bug report.
- [x] Add downloadable synthetic OpenAI Chat Completions examples when starter issue #2 is resolved.
- [x] Add a downloadable synthetic Anthropic Messages example.
- [x] Release the active stream reader immediately when the user cancels a pending read.
- [x] Keep the current-file import running when clearing an unrelated comparison.
- [x] Restore keyboard focus to the comparison chooser when clearing the baseline.
- [x] Return keyboard focus to the relevant chooser when a comparison import is cancelled.
- [x] Allow Escape on the active file selector to cancel a pending import and advertise the shortcut only during that read.
- [x] Cancel partially read session and baseline replacements in the extracted viewer and compare both saved reports with the original CLI comparison.
- [x] Check cancellation between UTF-8 chunks after 10,000 complete calls, including reader release and preservation of the previous comparison.
- [x] Keep expanded argument changes visible when switching the theme.
- [x] Skip rescanning repeated passes for exact-match searches with identical arguments.
- [x] Reuse session summaries when changing language or downloading JSON.
- [x] Label comparison imports explicitly in progress announcements.
- [x] Keep the selected loop's timeline accessible on high-contrast displays.
- [x] Verify the offline controls and export actions wrap at 320 pixels in both languages.
- [x] Describe the comparison deltas, timing requirements and JSON export in both website guides.
- [x] Test ZIP entry paths, deterministic metadata and file contents in CI.

## Release and import audit

- [x] Prepare v0.4.0 release notes for the comparison and JSON tools.
- [x] Verify both v0.4.0 downloads against a fresh build and synthetic imports.
- [x] Isolate ZIP verification from a developer’s existing site build and release archive.
- [x] Keep Python packaging checks separate from the dependency-free Node suite.
- [x] Flag malformed encoded function arguments without conflating them with JSON string literals.
- [x] Avoid converting out-of-range numeric tool arguments to null during normalization.
- [x] Recognize completed tool calls inside OpenAI Chat completion response envelopes.
- [x] Prevent branching Chat completion choices from forming false loops.
- [x] Test prompt boundaries for Codex image-only message events.
- [x] Handle Codex namespaces consistently with OpenAI Responses tools.
- [x] Show the raw JSONL source line range for a selected loop.
- [x] Include the same line range in CLI per-loop JSON.
- [x] Confirm source line numbers across blank lines, malformed rows and streamed CRLF.
- [x] Sort loops by estimated argument tokens with stable ties.
- [x] Show a comparison-friendly repeat rate in single-session CLI text.
- [x] Document the argument-free per-loop output in the website guides.
- [x] Cache category counts across language changes on large sessions.
- [x] Make the viewer show the correct translated text for unknown file read errors.
- [x] Keep both website FAQs aligned with the supported input formats.
- [x] Check all example downloads and their published MIME types under a project prefix.
- [x] Validate website metadata against built image dimensions.
- [x] Test CLI help examples as executable commands on synthetic data.

## Parser and export audit

- [x] Support OpenAI Chat custom tools with raw text inputs, keeping them distinct from functions.
- [x] Isolate tool IDs reused by alternative Chat completion choices.
- [x] Distinguish explicit Chat choice indexes from fallback positions when only some choices carry an index.
- [x] Reject invalid or repeated indexes on alternative Chat tool choices before they hide distinct calls as replays.
- [x] Validate alternative Chat response IDs so a numeric ID cannot collide with an anonymous response’s line number.
- [x] Demonstrate how anonymous response IDs affect replay counts for alternative Chat choices in both guides.
- [x] Explain stable Chat choice order and demonstrate recovery after a duplicate index in both guides.
- [x] Show how repeats within a Chat choice differ from replays of the full response in both guides.
- [x] Demonstrate how to find the original loop when a replay reverses Chat choices sharing a source line.
- [x] Show how missing assistant messages and tool lists move both Chat loops to the corrected replay in both guides.
- [x] Check both recovered loop locations and the hidden duplicate shortcut in the offline Chat replay exercise.
- [x] Verify keyboard focus on the second Chat loop in both languages in the extracted offline package.
- [x] Read legacy Chat function_call messages without requiring tool IDs.
- [x] Treat legacy Chat completion finish reasons consistently with direct messages.
- [x] Interrupt loops when a completed Chat tool choice lacks an assistant message while ignoring partial choices.
- [x] Check that tool finish reasons include a modern or legacy call and release sibling choice IDs when the call is absent.
- [x] Explain when an empty tool list invalidates an entire Chat completion in both standalone help translations.
- [x] Recognize completed Codex local_shell_call actions.
- [x] Reject empty local shell executable names while retaining empty arguments in corrected Codex and Responses calls.
- [x] Verify offline that a local shell replay points to the corrected printf call with an empty argument.
- [x] Read completed OpenAI Responses local shell actions with structured command arrays.
- [x] Support Responses MCP calls and distinguish servers with matching tool names.
- [x] Keep failed MCP calls out of repeat estimates.
- [x] Cover OpenAI Responses conversation changes using synthetic streams with repeated IDs.
- [x] Recover after a corrupt multi-call row and retry its valid tool IDs.
- [x] Test UTF-8 sequences split at every byte boundary in multilingual tool inputs.
- [x] Compare streaming and in-memory summaries with randomized deterministic chunk boundaries.
- [x] Skip wider pattern scans after a loop covers the entire remaining session.
- [x] Avoid serializing deduplication keys for anonymous calls.
- [x] Check detection against a simple reference implementation for overlapping patterns.
- [x] Include the matching mode in an optional detailed CLI export.
- [x] Offer detailed JSON downloads with the same loop locations in the viewer.
- [x] Verify detailed exports across baseline imports, filtering and zoom.
- [x] Explain how to compare two exported loop ranges in both guides.
- [x] Add a synthetic benchmark command for call-heavy files and long result records.
- [x] Verify benchmark counts against known synthetic loop lengths in CI.
- [x] Document changes since v0.4.0 in the changelog.

## Viewer and comparison audit

- [x] Keep expanded retry details open when changing language.
- [x] Keep expanded details on search or sort changes that preserve the same loop.
- [x] Preserve keyboard scroll position in long details after filtering.
- [x] Support composed and decomposed Unicode path searches.
- [x] Avoid allocating a filtered copy when all loops are shown in session order.
- [x] Add a minimum repeat-count filter for long sessions.
- [x] Keep the repeat threshold accessible at 320 px in both languages.
- [x] Explain threshold filtering and full-session exports in both guides.
- [x] Let keyboard users jump to the first and last result across pages.
- [x] Add cross-page shortcuts to localized keyboard help.
- [x] Include physical source lines in accessible loop button descriptions.
- [x] Expose per-loop repeated token estimates in the sorted list.
- [x] Display measured seconds or missing timing alongside time-sorted results.
- [x] Test equal-cost ordering across result pages in all sort modes.
- [x] Classify local shell actions as Run even when the tool name is namespaced.
- [x] Keep summary downloads independent of expanded retry text and raw search terms.
- [x] Give baseline read failures a distinct localized status.
- [x] Preserve current-session errors when clearing a baseline.
- [x] Distinguish cancellations of a comparison from current-session cancellations.
- [x] Test recovery after a read failure when selecting the same file again.
- [x] Verify the French website guide links back to the French offline viewer.
- [x] Add a direct link to the hosted guide’s synthetic downloads from each FAQ.

## Regression reports and parser coverage

- [x] Allow CI to detect a repeat budget violation with a distinct CLI exit code.
- [x] Add a comparison exit status when repeat count exceeds the baseline by a given threshold.
- [x] Expose the percentage-point repeat-rate change in detailed reports.
- [x] Include an argument-free category breakdown in detailed reports.
- [x] Include the approximate token share of all arguments that came from repeats.
- [x] Add one synthetic example showing a budget violation and how to inspect it offline.
- [x] Report mixed input sources in detailed reports without listing session identifiers.
- [x] Test malformed JSON immediately after byte order marks and empty lines.
- [x] Verify a Unicode BOM at the start of a concatenated file's second session.
- [x] Document Responses limitations when parallel streams are interleaved.
- [x] Keep incomplete Gemini tool invocations from collapsing into a missing-input loop.
- [x] Add synthetic nested Anthropic server-tool examples with proper result boundaries.
- [x] Verify exact matching treats Unicode JSON escapes and literal UTF-8 identically.
- [x] Make tool name detection handle shell tool names without relying on a generic substring.
- [x] Make tool category classification reusable by the CLI and viewer.
- [x] Export absolute byte counts and malformed counts in the benchmark without reading local logs.
- [x] Include category counts in the viewer’s accessible timeline description after zooming.
- [x] Add a first-run help link to the supported input formats from the viewer file chooser.
- [x] Compare summary downloads under explicit and default language settings.
- [x] Verify the standalone demo still starts in English with third-party requests disabled.
- [x] Add a French summary of the estimate caveats next to the site’s privacy explanation.

## Timeline and regression workflow audit

- [x] Announce a single set of category counts and cache counts per zoomed loop.
- [x] Preserve the viewer language fragment after opening format help.
- [x] Move keyboard focus to the opened help summary and check both languages.
- [x] Give the supported formats link sufficient contrast in both themes.
- [x] Distinguish empty search results from a file with no loops in the status announcement.
- [x] Avoid scanning every retry when a near-mode filter only uses tool category.
- [x] Add a keyboard shortcut to focus the search field outside editable controls.
- [x] Allow Escape to clear a search without resetting category and repeat filters.
- [x] Add a portable CLI exit-code table to both website guides.
- [x] Provide a reproducible current-versus-baseline budget example with synthetic inputs.
- [x] Test combined absolute and baseline budgets with the JSON detail option.
- [x] Check thresholds against near matches and standard input as the baseline.
- [x] Reject empty CLI paths instead of silently dropping the baseline.
- [x] Support a strict CLI option to report malformed records with a distinct exit status.
- [x] Document precedence when both a budget and strict parsing fail.
- [x] Distinguish a zero repeat rate from unavailable timing in the viewer.
- [x] Surface percentage-point change in the baseline comparison panel.
- [x] Verify the new comparison labels at 320px with long French text.
- [x] Expose the estimated repeated argument-token share in the viewer.
- [x] Add a sample with one intentional near match to the offline collection.
- [x] Demonstrate near-match metadata changes in both guides using that sample.
- [x] Include synthetic CLI regression workflows in the next changelog.

## Post-0.6 input integrity and reporting audit

- [x] Flag identified Gemini calls with missing or blank names before they join unrelated runs.
- [x] Reject malformed Gemini tool IDs with or without timestamps and preserve anonymous timestamped calls.
- [x] Explain when Gemini CLI calls need timestamps in the viewer’s English and French import help.
- [x] Cover complete Chat responses, stable IDs and choice order in standalone import help in both languages.
- [x] Explain empty and malformed Chat tool lists in the standalone viewer in English and French.
- [x] Give each starter agent its own bilingual walkthrough with source lines and a Gemini ID experiment.
- [x] Handle Claude Code user content containing bare strings alongside tool results.
- [x] Verify tool-result-only prompts and mixed image prompts in Anthropic Messages.
- [x] Break runs on malformed completed local shell actions while ignoring in-progress events.
- [x] Exercise full-line rollback when a malformed shell action follows a valid Responses call.
- [x] Check custom tool text validation in Chat, Codex and Responses.
- [x] Preserve separate scopes for namespaced and unqualified tool names that render alike.
- [x] Reject non-string namespaces on Codex and Responses tools before they can create false repeats or consume replay IDs.
- [x] Show how to distinguish a namespace change from a malformed call using line 5 of the Codex sample in both guides.
- [x] Verify valid UTF-8 across every byte split of an emoji and CRLF boundary.
- [x] Test truncated UTF-8 at EOF after otherwise valid session data in both CLI input positions.
- [x] Add an absolute CLI repeat-rate ceiling for sessions of different lengths.
- [x] Check rate budget equality, invalid percentages and combined strict status.
- [x] Document the rate ceiling with synthetic passing and failing examples in both site guides.
- [x] Show the signed rate change in the CLI text comparison.
- [x] Include matching mode in plain text reports to distinguish saved near-mode results.
- [x] Explain the argument token heuristic in CLI help.
- [x] Add a downloadable synthetic Responses stream with a replayed final event.
- [x] Demonstrate stream deduplication in English and French guides.
- [x] Test the streamed sample through the standalone viewer and CLI.
- [x] Verify offline ZIP contents include every documented synthetic input.
- [x] Give maintainers a pre-publication check for translated path searches and keyboard error recovery in the local ZIP.
- [x] Check narrow-screen comparison layout with unavailable timing and malformed records together.
- [x] Test keyboard navigation after filtering removes the selected loop on a later page.
- [x] Measure the large-log cost of near matching on changing retry metadata.

## Loop inspection and diagnostics

- [x] Filter single-step retries separately from multi-step sequences in both languages.
- [x] Verify shape filters survive mode changes and reset when importing another session.
- [x] Sort by pass count to surface persistent retries independently of pattern width.
- [x] Sort by pattern width to find the most complex repeated sequences.
- [x] Verify tie ordering and retained selection when switching between structural sorts.
- [x] Explain passes, repeated calls and steps with a worked example in both guides.
- [x] Show a per-loop source format in mixed-session details.
- [x] Show a per-loop source format in the detailed JSON export.
- [x] Verify detailed output never includes user-defined tool namespaces or server labels.
- [x] Count single-step and multi-step loops in detailed reports.
- [x] Report how many calls match exactly inside each near-mode loop.
- [x] Test a near loop whose later passes return to the first arguments.
- [x] Surface exact versus changed calls beside near-mode details in the viewer.
- [x] Explain how near mode can merge several shorter exact loops.
- [x] Offer a filter for near loops with changed arguments.
- [x] Keep the changed-argument filter coherent when leaving near mode.
- [x] Add an example with a repeated multi-step sequence to the bilingual sample library.
- [x] Check detailed source ranges against a multi-step fixture with interleaved tool output.
- [x] Show the widest repeated sequence in the plain CLI report.
- [x] Expose the maximum supported pattern width in CLI help and both guides.
- [x] Verify detection at the 12-step limit with repeated output events across chunk boundaries.
- [x] Verify a 13-step unique pattern does not create a false shorter loop.

## Input diagnostics and source navigation

- [x] Capture physical line count, blank lines and duplicate call IDs during JSONL parsing.
- [x] Roll back duplicate counts from discarded multi-call lines and verify replay recovery.
- [x] Verify final line counts for empty trailing fragments and CRLF streams.
- [x] Include input diagnostics in detailed CLI and browser reports for both files.
- [x] Surface duplicate counts and input lines in a collapsible bilingual import summary.
- [x] Keep baseline diagnostics synchronized after aborted or failed replacements.
- [x] Explain skipped replays versus malformed lines in both guides.
- [x] Track calls with valid timestamp coverage for timing diagnostics.
- [x] Distinguish missing from reversed timestamps in detailed duration estimates.
- [x] Explain unavailable duration for the selected loop in both languages.
- [x] Add a bounded list of malformed line numbers to detailed reports.
- [x] Verify large malformed inputs keep bounded diagnostics and omit raw content.
- [x] Show the original line of each first-pass step in imported loop details.
- [x] Include the first repeated call’s line number in detailed JSON.
- [x] Show the line of each changed near-mode retry beside its pass number.
- [x] Add a local source-line lookup to select loops spanning a requested line.
- [x] Handle several loops on the same physical line and document the tie rule.
- [x] Verify source lookup across pages and with user-selected sort order.
- [x] Localize missing-line feedback and restore focus after a successful lookup.
- [x] Test long numeric line labels and disclosure controls at 320 pixels.
- [x] Document the difference between call positions and source line numbers.
- [x] Add a synthetic malformed-log tutorial that demonstrates recovery and strict status.

## Import recovery, comparison and parser audit

- [x] Show the first malformed line numbers in the viewer’s import details for the session and baseline, with the number of omitted entries when the list is truncated.
- [x] Distinguish a line outside the imported file from one excluded by active filters or outside any loop.
- [x] Keep the source-line lookup’s value and pending feedback synchronized when switching language or matching mode.
- [x] Restore each matching mode’s previous loop selection when switching between exact and near.
- [x] Preserve the viewer’s scroll position when changing locale with a loop selected on a later page.
- [x] Check export filenames and report totals after clearing a failed comparison.
- [x] Include baseline-relative percentage-point budgets in the CLI for comparing sessions of different lengths.
- [x] Document integer precision, negative deltas and exact threshold equality for percentage-point budgets.
- [x] Add a locally runnable CI budget example for logs piped from stdin and a file baseline.
- [x] Expose timing coverage across repeated intervals so a few bad timestamps can be distinguished from unavailable timestamps throughout a loop.
- [x] Add a synthetic log demonstrating timestamps that move backward and valid events that follow.
- [x] Include estimates of elapsed time in minutes and seconds when the selected loop spans more than a minute.
- [x] Review Realtime-style OpenAI Responses request envelopes for nested user input boundaries and test a documented envelope shape.
- [x] Validate Codex session metadata transitions when appending several independently captured rollouts.
- [x] Verify same tool IDs from different source formats never deduplicate in a mixed file.
- [x] Check argument normalization with deeply nested object keys that resemble inherited JavaScript properties.
- [x] Measure parse and initial render costs for many short rows versus a few very long rows with equivalent total input size.
- [x] Verify large-argument previews truncate before adding ellipses without retaining generated display strings across filters.
- [x] Check a 320-pixel light-theme session with long names and malformed baseline input using keyboard and automated accessibility tests.
- [x] Verify guide back links and release links with static hosting both at the domain root and at a project subpath.
- [x] Regenerate the README and landing screenshots with the source-line lookup visible on real synthetic results.
- [x] Add a maintainer checklist for verifying the release HTML and website archive against the tagged source.

## After 0.8 — actionable reports and faster navigation

- [x] Explain which CLI budgets failed on stderr without changing stdout or strict priority.
- [x] Identify the file role when strict mode rejects malformed lines from one or both inputs.
- [x] Document budget failures and exit status handling in both guides with a combined example.
- [x] Add an absolute repeated argument token budget for CI.
- [x] Add a baseline token increase budget and verify it with stdin in either position.
- [x] Document how to calibrate a token budget against a synthetic trace and avoid treating it as billed usage.
- [x] Show usable interval totals and timing issues per file in detailed JSON, including sessions with no repeats.
- [x] Include first repeated call positions alongside first repeated lines in detailed JSON.
- [x] Provide source ranges for the individual steps of a loop’s first pass in detailed JSON.
- [x] Add a filter for loops with unavailable time estimates.
- [x] Add a filter for loops whose timing goes backwards and cover interaction with near matches.
- [x] Let readers sort loops by physical line span, breaking ties by occurrence.
- [x] Add filterable repeat-token minimums to the viewer.
- [x] Show repeat and token totals for filtered results separately from the complete session.
- [x] Verify filtered totals and unfiltered downloads on paginated lists in both languages.
- [x] Add an accessible way to clear a pending line lookup with Escape.
- [x] Speed up source line lookup in session order using ordered, non-overlapping loop ranges.
- [x] Benchmark a large number of distinct short loops, including lookup on the final page.
- [x] Check Realtime final response snapshots and item replay behavior using documented synthetic envelopes.
- [x] Exercise user prompts in Realtime conversation item server events and deduplicate echoed items.
- [x] Check how missing names in completed Responses and Codex calls affect sequence boundaries.
- [x] Verify tool call replay behavior when snapshots are repeated after a malformed row.
- [x] Add a synthetic trace with mixed timing issues and document expected coverage in both guides.
- [x] Check keyboard traversal of filtered and empty states at 200% zoom.
- [x] Verify the standalone viewer at a local path containing spaces, accents and a hash.

## Copilot session events and offline workflows

- [x] Parse GitHub Copilot SDK tool execution starts, preserving optional JSON arguments and ignoring completion records.
- [x] Separate Copilot sessions and user turns, including logs with restarted IDs.
- [x] Distinguish Copilot agent IDs in signatures and replay detection.
- [x] Preserve Copilot MCP server identity, including older configured keys and original tool names.
- [x] Verify incomplete Copilot starts roll back cleanly and do not consume IDs.
- [x] Extend mixed-format replay coverage to Copilot and verify delivery through a split UTF-8 stream.
- [x] Add a downloadable synthetic Copilot SDK example with a tool result, timestamps and a user boundary.
- [x] Demonstrate Copilot MCP aliases and legacy server display names in a downloadable bilingual example.
- [x] Find Copilot MCP loops by logged aliases from any pass in exact and near modes.
- [x] Explain Copilot MCP server fields and alias searches in both languages inside the standalone viewer.
- [x] Show the matching Copilot alias with its original casing and source line beside the corresponding loop step.
- [x] Identify the first matching pass for a Copilot alias on a repeated step in English and French.
- [x] Resolve partial alias matches across steps in call order in both modes, including category-filtered searches.
- [x] Trace a matching alias even when an earlier tool name or argument already matched the query.
- [x] Verify that switching modes never reuses an alias outside the current loop when a retry changes its timeout.
- [x] Walk through both alias traces in the guides and check the localized results in the offline package.
- [x] Link directly from the README to the Copilot MCP download and keep keyboard focus on that example across language changes.
- [x] Support direct links to every sample in both guides and verify keyboard downloads from each offline fragment.
- [x] Give README readers bilingual starter log links and verify focus after language navigation at 320 px.
- [x] Group all sample links by coding agent, API and diagnostic in a bilingual index usable without JavaScript.
- [x] Align the sample columns and keep 44 px touch targets with text wrapping at 320 px in both languages.
- [x] Return from a focused download to the matching sample index entry with Escape, including direct links.
- [x] Return from any sample index entry to the filter with Escape and select the query for editing.
- [x] Check that every offline download returns to an editable, fully selected query from both keyboard navigation paths.
- [x] Focus the Copilot MCP download directly so Enter works on every sample without an extra Tab.
- [x] Put the replay counts and original-call lookup beside the OpenAI Responses download in both guides.
- [x] Verify the Responses replay counts and keyboard jump to calls 1–3 in each offline language.
- [x] Prevent false loops across malformed Chat function, custom and legacy tool names, including completed choices.
- [x] Break repeats across malformed Chat tool lists and release sibling IDs for corrected messages and completions.
- [x] Demonstrate how an empty Chat tool list and a list containing null affect the same two reads in both guides.
- [x] Verify that repairing the Chat tool list clears the offline warning and restores the loop on lines 1–3 in both languages and matching modes.
- [x] Document which Chat name fields to preserve and how a malformed call affects neighboring reads in both guides.
- [x] Break repeats and roll back the line for invalid client and server tool names in Claude Code and Anthropic Messages.
- [x] Flag tool_use stops missing their tool blocks in Anthropic Messages and Claude Code while retaining valid replay boundaries.
- [x] Show how removing a tool name changes repeat counts in the Anthropic sample in English and French.
- [x] Demonstrate restoring both repeats after a missing Anthropic tool block in both sample guides.
- [x] Verify that restoring an Anthropic name or tool block clears the offline error selector and restores the loop on lines 2–6.
- [x] Explain which Anthropic and Claude Code fields to restore after a missing tool block or name in bilingual standalone help.
- [x] Reject blank or non-string replay IDs in OpenAI, Codex, Claude Code and Anthropic calls while retaining anonymous calls.
- [x] Explain how to replace call IDs while preserving replay counts in both import guides.
- [x] Cache distinct aliases per exact loop step for repeated searches while respecting category filters.
- [x] Benchmark first and subsequent unsuccessful searches on 100,000 calls and verify a final-pass alias.
- [x] Reuse exact search and per-step aliases in near mode when no calls carry retry metadata.
- [x] Measure near and exact alias searches on separate pages so each mode builds its own cache.
- [x] Verify Copilot aliases from both passes in the extracted offline viewer in English and French.
- [x] Show the Copilot format in the viewer and both landing FAQs.
- [x] Verify the new sample’s JSON downloads against CLI output for both matching modes.
- [x] Document filtered totals, token thresholds, timing filters and source-span sorting in both guides.
- [x] Explain first-pass line arrays and first repeated call indices with the multi-step example.
- [x] Verify all documented CLI token budget commands and return codes directly from both guides.
- [x] Exercise strict diagnostics with duplicate budget flags and paths after the option terminator.
- [x] Test filtered summaries and timing controls on a 320-pixel French page with keyboard navigation.
- [x] Improve timing filter readability for narrow result panels.
- [x] Keep line span sorting specific to imported files with visible source numbers.
- [x] Review output item deduplication when a Realtime session starts midway through a response.
- [x] Surface file-level timing coverage beside comparison estimates.
- [x] Add a regression case for fractional seconds at minute boundaries and zero-second intervals.
- [x] Audit supported-format lists across viewer help, website, README and launch drafts.
- [x] Add an offline CLI and browser verification recipe for maintainers using the same synthetic session.
- [x] Verify all 11 v0.9.0 samples against CLI detailed output in exact and near modes after downloading the packaged site.

## After 0.9 — packaged verification, imports and comparison

- [x] Make offline package verification reproducible for maintainers using the website archive and all its samples.
- [x] Check every packaged example link by filename in both guide languages.
- [x] Confirm downloadable example links still resolve when guides open from a directory containing spaces and accents.
- [x] Add a stateless link from the landing FAQ to the exact place showing the supported import schemas.
- [x] Show example outcomes alongside downloads so users can check their first run.
- [x] Clarify in both guides which viewer reports omit tool names and arguments.
- [x] Document how to preserve session boundaries when concatenating exported JSONL files.
- [x] Use Copilot's recorded occurrence time for copied agent events when the original timestamp is available.
- [x] Verify replays in Copilot logs with repeated completion events and interleaved agents.
- [x] Check Realtime duplicate detection when a malformed snapshot precedes a valid snapshot of the same partial capture.
- [x] Prevent a stale Realtime conversation binding from affecting an unrelated response ID.
- [x] Bound retained Realtime metadata once the capture identifies its conversation.
- [x] Check that aborting a large baseline does not discard an already imported current file or its filters.
- [x] Verify that a failed baseline replacement preserves the previously displayed timing coverage.
- [x] Explain coverage separately from duration deltas in the bilingual comparison help.
- [x] Verify report parity for a baseline comparison with different timing issues in each file.
- [x] Exercise timing and source sort together after changing matching mode on an imported file.
- [x] Check keyboard reachability of comparison controls without a pointer at 200% zoom.
- [x] Verify keyboard scroll and focus when clearing a timing filter on the last results page.
- [x] Measure the first render and filter changes for a session with many long distinct arguments.
- [x] Verify selecting a source line remains responsive after filtering and changing to French.
- [x] Audit automated translations of controls that stay visible after switching files mid-import.

- [x] Reject malformed Copilot agent and MCP identities while retaining corrected replays.

- [x] Explain Copilot replay counts and session resume boundaries in both guides.

- [x] Reconcile partial OpenAI Responses streams with raw and wrapped conversation snapshots.

## Guide navigation and sharing

- [x] Give each guide localized social previews and check the hosted image size and URL.
- [x] Link directly to formats, samples and CLI exit codes from each guide menu.

- [x] Import a packaged sample from both sandboxed landing demos without a web server.
- [x] Check that packaged screenshots decode at their declared dimensions in both locales.

## Investigating incomplete timing

- [x] Filter partially measured loops separately from loops with zero usable intervals.
- [x] Show measured intervals across all filtered results, including off-page loops.
- [x] Walk through partial timing and zero coverage in both localized guides.
- [x] Check that a zero-second gap counts as measured when filtering.
- [x] Expose the number of untimed repeats in detailed CLI text.
- [x] Document how simultaneous calls and clock reversals affect elapsed time.
- [x] Benchmark timing filters on mixed timestamp coverage at 100,000 calls.
- [x] Test French timing coverage at 200% zoom with a multi-page result set.

## Release and onboarding checks

- [x] Verify offline guide downloads by clicking the links and comparing the saved bytes.
- [x] Detect dangling local fragment links on all four packaged pages.
- [x] Compare the packaged viewer with the built viewer before checking sample exports.
- [x] Check that both packaged landing pages display the correct localized social image by content.
- [x] Verify localized full-screen demo links from the extracted archive.
- [x] Test offline CLI parity for comparison exports using two packaged samples.
- [x] Exercise keyboard access to every FAQ disclosure in both languages.
- [x] Verify the site skip links land focus in main content on both guides.
- [x] Test the language switch from the guide at a narrow viewport with large text.
- [x] Check the print layout for clipped CLI examples in both guides.
- [x] Verify that a hosted build with a percent-encoded project path resolves all canonical URLs.
- [x] Validate archived guide links when the extraction path contains a literal percent sign.

## Portable releases and readable reports

- [x] Prevent landing headlines overflowing at 320px with doubled text.
- [x] Publish the timing filters and offline guide download fix with tested portable assets.
- [x] Verify that a keyboard user can leave each embedded demo and reach the guide.
- [x] Check French navigation wrapping at tablet widths with enlarged text.
- [x] Validate links to both full-size screenshots when extracted locally.
- [x] Verify that hosted guides still serve sample bytes when scripts are disabled.
- [x] Check standalone viewer print output for clipped loop details.
- [x] Document how to verify downloaded viewer bytes from a source archive.
- [x] Exercise a hosted build under a path with non-Latin characters.
- [x] Verify the embedded demo can save a report in both languages.

## Timing and comparison diagnostics

- [x] List missing and reversed timestamp causes in plain CLI summaries.
- [x] Show the first affected repeat line in detailed timing diagnostics.
- [x] Distinguish missing start and end timestamps in regression fixtures.
- [x] Verify comparison coverage when the baseline has zero repeats.
- [x] Test timestamp equality across UTC offsets and daylight saving transitions.
- [x] Check malformed timestamp strings that JavaScript normalizes into valid dates.
- [x] Benchmark comparison export for two large synthetic logs.
- [x] Test filtered coverage when switching between exact and near comparison modes.
- [x] Confirm detailed exports remain deterministic across host time zones for offset timestamps.
- [x] Document how to read a time delta when either session contains untimed repeats.

## Finding timing gaps

- [x] Show the first untimed repeat’s physical line in the selected loop in English and French.
- [x] Identify each file’s first untimed repeat in plain CLI comparisons.
- [x] Walk through the affected line in both mixed timing guides.

## Print accessibility

- [x] Give tool names dark text on white paper even when the viewer uses its dark theme.

## CLI onboarding

- [x] Match singular CLI counts to the OpenAI Chat walkthrough and test its actual output.

## Navigating timing gaps
- [x] Benchmark a gap at the end of 50,000 loops and skip earlier measured loops using the source line index.

- [x] Jump to the first loop with untimed repeats across pages in the current filtered order.
- [x] Verify keyboard navigation in French at narrow widths and after changing matching modes.
- [x] Explain the jump and how filters affect it in both guides.

## Discovering near matches

- [x] Offer a keyboard-accessible switch when a log has near matches and zero exact repeats.
- [x] Measure near-match scans on 100,000 distinct calls and 50,000 changing-timeout pairs.
- [x] Skip discovery for empty exact results when no call has retry metadata or command whitespace to relax.
- [x] Check filtered comparisons and export mode before and after switching.
- [x] Connect the timeout walkthrough to the new action in both languages.

## Offline timing release

- [x] Document source-line timing diagnostics, near-match discovery and printing in the 0.11.0 release notes.
- [x] Verify both published 0.11.0 downloads against the tagged source and update the source ZIP walkthrough.

## Terminal onboarding

- [x] Fit CLI help in 80 columns and show runnable timing and budget examples.
- [x] Explain missing budget values and repeated stdin inputs before reading files.
- [x] Document terminal help and option-like filenames in the quick start.
- [x] Let CI require complete repeat timing across both inputs while preserving JSON output.
- [x] Walk through a failed timing comparison in both localized CLI guides.

## Timing comparisons

- [x] Show the first affected source line and timing problems for each file in import details.
- [x] Explain how to distinguish session and baseline timing problems in both guides.
- [x] Verify that near-only timing warnings appear and clear in both inputs and agree with CLI timing checks.
- [x] Identify the first untimed repeat by file-wide call position when multiple loops share a JSONL line.
- [x] Show the selected loop’s untimed call position in English and French at mobile width.
- [x] Jump to a one-based call position across filtered pages when several loops share one source line.
- [x] Connect the detailed JSON position to a worked multi-step lookup in both guides.
- [x] Benchmark 100 call-position checks across 50,000 loops sorted by estimated tokens.
- [x] Reuse session order for sorted call lookups and unfiltered source lines, preserving shared-line ties.
- [x] Show whole-file interval coverage in import details even without a baseline or with active filters.

## Offline release 0.12.0

- [x] Document call-position lookup and the timing check with a reproducible CLI example.
- [x] Verify both published downloads against the tagged source and refresh the contributor walkthrough.

## Bilingual navigation

- [x] Move keyboard focus to translated section targets and continue with Tab from the FAQ.
- [x] Verify keyboard access to all seven guide destinations in both languages without JavaScript at 320 px.
- [x] Keep the active demo, FAQ or guide section when switching language after direct links and history navigation.
- [x] Verify translated section links in both directions from an extracted offline website.
- [x] Check keyboard focus after activating offline language links with Enter in the release ZIP.
- [x] Test the keyboard path from the language switch into both embedded demos and skip to search at 320 px.
- [x] Add linked English and French keyboard guides for demo search and navigation across filtered pages.
- [x] Return from search to the selected loop with Enter, preserving page position and respecting text composition.
- [x] Walk through the router search and return shortcut in both guides and embedded demos.

## OpenAI Responses shell batches

- [x] Count shell_call command lists once per tool invocation and isolate execution environments in both matching modes.
- [x] Reject malformed shell environments before they consume corrected call IDs in Codex and Responses logs.
- [x] Reject blank commands in completed shell batches before they can suppress corrected calls as replays.
- [x] Demonstrate how a corrected shell batch reuses its ID and starts a new near match in both guides.
- [x] Verify the corrected shell sample offline in both languages, including the near match’s accessible line range.
- [x] Reject shell container references with missing, blank or non-string IDs and retain corrected calls on subsequent lines.
- [x] Demonstrate the difference between changing and removing a shell container ID in both sample guides.
- [x] Explain container ID requirements and near matching in the standalone viewer’s bilingual import help.
- [x] Provide a synthetic shell batch download and compare retry timeouts in both guides.
- [x] Match pasted commands with literal quotes or backslashes as well as their escaped JSON previews.
- [x] Find quoted text and Windows paths in later retry descriptions, including pasted JSON strings.
- [x] Walk through second-pass timeout search in both guides and verify accented retry paths across Unicode forms.
- [x] Demonstrate quoted search across exact and near modes with a downloadable shell retry example.
- [x] Explain shell batches and replay IDs in standalone import help in both languages at 320 px.
- [x] Distinguish blank shell commands from valid empty arguments with a bilingual local shell example in the standalone viewer.
- [x] Show how to correct a string-valued shell environment in English and French import help.
- [x] Locate the first skipped duplicate by physical line in import details and detailed JSON, excluding malformed snapshots.

## Replay diagnostics

- [x] Benchmark the first lookup outside 50,000 exact loops, including the check for a near match.
- [x] Reuse exact loops for sessions without retry metadata while retaining independent selections in each mode.

- [x] Point to near matching when only a near loop covers the requested call or line, including sessions with other exact loops.
- [x] Verify baseline duplicates never enable session navigation after an import or a change of matching mode.

- [x] Jump directly from session import details to the first duplicate’s original call, with feedback for hidden and unmatched calls.
- [x] Document the session shortcut and how to retry a filtered lookup in both guides.

- [x] Identify the original call by its one-based position when several calls share the first replay’s source line.
- [x] Explain replay lookup in both guides and test selection of the second loop on a shared source line.
- [x] Show skipped call counts and the first replay line separately for each input in plain CLI reports.
- [x] Explain why three distinct reads yield two repeats and three replayed IDs in both guides.
- [x] Trace the first replay to its retained source line across resumed sessions, late conversation IDs and malformed snapshots.
- [x] Show the original line alongside the replay in CLI comparisons and both viewer languages.
- [x] Roll back pending stream response IDs when a malformed output event is discarded before its snapshot.

## Offline release 0.13.0

- [x] Document shell retries, source lines for replayed calls and bilingual keyboard navigation with examples from the release.
- [x] Verify the published assets against the tagged source and update the contributor walkthrough.
- [x] Link the complete offline site ZIP from the README and both guides so readers can save the viewer and samples together.

## Offline release 0.14.0

- [x] Document the replay shortcut, near-match guidance and stream recovery with a CLI comparison.
- [x] Verify the published viewer and site ZIP against the tagged source archive and update the contributor walkthrough.

## Follow-up checks

## Offline release 0.15.0

- [x] Provide a keyboard walkthrough and a reproducible Realtime CLI example in the release notes.
- [x] Rebuild both published downloads from the tagged source and verify the offline keyboard walkthroughs and reports.

- [x] Verify the complete keyboard walkthrough from each offline guide with network requests blocked.
- [x] Link both keyboard walkthroughs to their localized demos and put the search, details and return steps in execution order.
- [x] Jump between a focused loop and its scrollable details with Enter and Escape, including on filtered pages.
- [x] Isolate Realtime calls across sequential conversation.created events before response snapshots arrive.
- [x] Provide an OpenAI Realtime sample for mid-response imports, replay detection and user turn boundaries in both guides.
- [x] Explain Realtime export order and concurrent conversations in the bilingual import help, guides and landing FAQs.

- [x] Use Node 24-compatible GitHub Actions in the checks and Pages workflows while testing the project on Node 22.

- [x] Keep browser test discovery at one copy per engine while a release source archive is extracted under Git metadata.
- [x] Document isolated Playwright output directories for concurrent local browser checks and verify portable imports in parallel.

- [x] Wait for session diagnostics before importing the baseline in the malformed-line regression test.
- [x] Identify the first import error in both languages for sessions and baselines without showing raw parser messages.
- [x] Announce the reason beside each recovered import warning before users open Import details.
- [x] Distinguish the first 20 skipped session lines in source lookup and show the first error reason in both languages.
- [x] Show each retained line’s own error reason during source lookup without exporting the reasons in JSON reports.
- [x] Select a skipped session line in Import details and focus its explanation without retyping the line number.
- [x] Read skipped session reasons in place while moving through the selector by keyboard, preserving the source lookup.
- [x] Verify Home and End reach the first and last saved errors in the extracted viewer with 21 malformed records in both languages.
- [x] Teach inline keyboard review and the optional jump to source lookup in both recovery walkthroughs.
- [x] Inspect multiple baseline errors in Import details while keeping session lookup and selection independent.
- [x] Expose the selected baseline error as the selector’s accessible description after keyboard navigation and language changes.
- [x] Demonstrate independent session and baseline line explanations with the recovery sample in both guides.
- [x] Check the offline selectors by keyboard in both languages, including different simultaneous session and baseline errors.
- [x] Verify independent accessible descriptions at the 20-error limit in the offline viewer and restore keyboard focus when clearing a comparison.
- [x] Teach keyboard users how to inspect a second import error from the skipped-line selector in both guides.
- [x] Demonstrate how to tell truncated JSON from a valid JSON value with an invalid event shape in both guides.
- [x] Walk through line 2, blank line 3 and retained call 2 in both recovery guides and explain the lookup limit.
- [x] Verify the packaged recovery walkthrough in both languages, including keyboard focus when switching from source lines to calls.
- [x] Verify translated warnings, their removal and the repeat count after repairing the packaged recovery sample offline.
- [x] Show the first malformed line and reason even when the viewer cannot recover any supported calls.
- [x] Include the same line and reason in CLI failures for either input while keeping report output empty.
- [x] Explain the first skipped line separately for recovered sessions and baselines in CLI text reports.
- [x] Show additional skipped lines and safe reasons in CLI text reports up to 20 per input, with a count for the rest.
- [x] Walk through a second baseline error in both guides using the CLI and the same edited sample as the viewer.
- [x] Give CI users the first error reason for each input on strict-mode stderr while preserving JSON report bytes.
- [x] Identify missing Chat assistant messages, missing Chat calls and missing Anthropic tool blocks in CLI and bilingual viewer diagnostics.
- [x] Distinguish malformed shell batches, environment types, container IDs and local exec commands without exposing command text.
- [x] Verify offline keyboard review of shell environment and container errors in a baseline while preserving the session’s command warning.
- [x] Identify invalid tool names, MCP server names, MCP input objects and missing Copilot call IDs in CLI and translated viewer warnings.
- [x] Walk through three MCP field errors and a corrected replay in both guides and verify the keyboard exercise offline.
- [x] Report up to 20 safe line reasons on CLI import failure when a session or baseline has no usable calls.
- [x] Let keyboard users expand up to 20 localized errors for a rejected file while retaining the previous session and baseline.
- [x] Verify offline that a failed baseline replacement preserves the selected comparison error and session lookup, then clears its error list with the comparison.
- [x] Show how to inspect a rejected comparison file and distinguish its line numbers from the active baseline in both guides.
- [x] Return keyboard focus from a failed import summary to the correct session or baseline file selector with Escape.
- [x] Check both failed-import Escape shortcuts in the extracted ZIP, including preservation of the active source lookup.
- [x] Document keyboard review of failed imports and both return destinations in the bilingual standalone shortcut reference.
- [x] State when a failed baseline replacement leaves the previous comparison active in both viewer languages.
- [x] Compare both offline JSON exports with the CLI after a rejected baseline and a successful retry in both languages and matching modes.
- [x] Expose the active baseline source and call count as an accessible description on both JSON download buttons.
- [x] Announce exact or near matching on all three export buttons and include baseline details only for comparison exports.
- [x] Show and announce full-session download coverage whenever result filters are active, including searches with no matches.
- [x] Verify offline that hiding every loop preserves the session PNG and both JSON comparison reports in both languages.
- [x] Clarify full-session download coverage while the timeline is zoomed and restore the filter notice when zoom ends.
- [x] Check the extracted viewer’s PNG and bilingual download notice as a search clears timeline zoom.
- [x] Announce both active filters and timeline zoom on all download buttons when navigating between loops.
- [x] Compare both offline JSON downloads with the CLI while search and zoom show just the second Chat loop, across exact and near modes.
- [x] Walk readers through finding a hidden loop in a saved comparison using the Chat replay and Codex samples in both guides.
- [x] Keep search and failed-import keyboard help available with one or zero matching loops.
- [x] Expose the selected call range on the timeline zoom button as selection, language and search results change.
- [x] Stop false repeats across Gemini calls with a tool name but neither an ID nor a valid timestamp.
- [x] Demonstrate both ways to restore the missing Gemini read on line 5 in the English and French guides.
- [x] Verify the extracted viewer flags the missing Gemini identifiers and links the repaired loop to lines 3–7 after either repair.
- [x] Pace offline comparison exports below Chromium’s download limit and report the example, mode, format and click target on failure.
- [x] Distinguish malformed Gemini tool_id and parameters fields with localized, value-free import diagnostics.
- [x] Check offline keyboard review of both Gemini field errors and confirm a corrected read can reuse the skipped ID.
- [x] Show how to encode Gemini calls with no arguments in bilingual standalone import help.
- [x] Give string-valued Gemini parameters a specific repair hint without printing the supplied text.
- [x] Describe the active baseline on Compare file and Clear comparison through failed replacements, retries and keyboard clearing.
- [x] Identify the displayed session and call count on Open JSONL after failed imports, language changes, retries and reset.
- [x] Wait for all 211 calls before testing whether source lookup preserves the sort across pages in WebKit.
- [x] Wait for skipped session lines to load before opening Import details by keyboard or starting a baseline read in source lookup tests.
- [x] Check that Escape identifies the retained one-call baseline and three-call session after rejected offline replacements in both languages.
- [x] Include the localized failure reason on the affected file chooser when focus returns, then remove it on retry.
- [x] Show how to save a comparison report and identify a damaged baseline in both CLI guides.
- [x] Demonstrate why a truncated record interrupts a loop while a blank line preserves it in both guides.

- [x] Verify the release download and CLI continue to agree on generated data after future changes.
- [x] Review new reproducible reports in this repository. Keep starter tasks available for contributors.

## Anthropic MCP connector

- [x] Recognize MCP tool invocations, distinguish servers and roll back malformed messages.
- [x] Provide a bilingual downloadable example with identical reads on two servers.
- [x] Explain provider-specific MCP server fields and qualified tool search in the standalone viewer.

## OpenAI Responses MCP imports

- [x] Break sequences on malformed completed MCP calls and retain corrected snapshots.
- [x] Demonstrate failed calls, successful retries and replay diagnostics in a downloadable sample.
- [x] Keep the imported session and replay shortcut available when following a French viewer link or navigating back.

## Offline release 0.16.0

- [x] Provide reproducible CLI examples and a replay lookup walkthrough for the MCP samples.
- [x] Verify published assets against the tagged source and test language navigation with a loaded MCP sample offline.
- [x] Run the same bilingual MCP replay and history checks in browser tests and extracted ZIP verification.
- [x] Verify that the demo fragment receives keyboard focus before tabbing into the offline walkthrough.

## Offline release 0.17.0

- [x] Include keyboard instructions, Copilot alias search and reordered Chat replay examples in the release notes.
- [x] Compare both published downloads with the tagged source and check the 19 samples in both languages offline.

## Standalone viewer bookmarks

- [x] Keep the URL language in sync with the viewer button across reloads without adding history entries.
- [x] Preserve keyboard focus on loop results and expanded argument changes during language navigation.
- [x] Explain and verify that bookmarks reopen the demo in the chosen language and require a fresh import.

## Sample discovery

- [x] Identify source formats in both sample indexes so a source search includes diagnostic logs and Chat choice examples.
- [x] Offer a bilingual reset button when no samples match and return focus to the cleared filter.
- [x] Jump from a single search result to its download link with Enter while preserving the query for keyboard return.
- [x] Test both keyboard paths in extracted guides when the URL already targets the matching sample.
- [x] Link a unique search result to its translated download using only the sample ID and restore the section link when the index closes.
- [x] Check every packaged sample in both languages by switching from a different download through the search filter.
- [x] Restore the translated search result when focus returns to the sample index after browser history navigation.
- [x] Find samples from README command paths in both guides, including Windows path separators.
- [x] Find a downloaded sample by a copied full path with spaces or quotes while keeping directory names out of navigation links.
- [x] Verify each offline sample by full Unix and quoted Windows paths and check that filtering preserves the original URL.
- [x] Verify Unix and Windows CLI paths for every packaged sample and follow the translated result from a different fragment.
- [x] Explain how to check later source lines when errors exceed the viewer’s 20 saved reasons.
- [x] Explain session and baseline error selectors and their limits in both languages in the standalone viewer.
- [x] Connect strict CLI troubleshooting to a downloadable recovery exercise and distinguish physical lines from call positions in the README.
- [x] Filter both sample indexes by translated name or filename, hide empty groups and keep keyboard return available.
- [x] Verify each packaged filename finds one link and preserves its filter across a keyboard round trip in both languages.

## Ongoing checks

- [ ] Watch main for CI regressions, rerun the full local suite hourly and update the progress log every four hours.
- [x] Confirm the repository description and topics are visible on GitHub.
- [ ] Record closing counts and outstanding issues at the end of the work window.
