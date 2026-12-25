# Changelog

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
