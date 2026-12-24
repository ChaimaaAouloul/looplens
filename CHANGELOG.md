# Changelog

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
