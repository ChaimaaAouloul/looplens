# LoopLens

[![Checks](https://github.com/ChaimaaAouloul/looplens/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/ChaimaaAouloul/looplens/actions/workflows/check.yml)

**Find the moment your AI coding agent started repeating itself.** Drop a session log into LoopLens to see which commands ran again, how often and what changed between sessions. Runs offline in your browser with no installation, telemetry or API keys.

[Download LoopLens for offline use](https://github.com/ChaimaaAouloul/looplens/releases/latest/download/looplens.html) · [Release notes](https://github.com/ChaimaaAouloul/looplens/releases/latest) · [Good first issues](https://github.com/ChaimaaAouloul/looplens/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22good%20first%20issue%22)

![Selecting a loop, searching for router and switching to French and light mode](docs/demo.gif)

## Quick start

Open the downloaded **looplens.html** in a modern browser. Everything you need for the demo is in that one file.

For the CLI or development, [download the source ZIP](https://github.com/ChaimaaAouloul/looplens/archive/refs/heads/main.zip), extract it and open **index.html**. Or use a local checkout.

```sh
git clone https://github.com/ChaimaaAouloul/looplens.git
cd looplens
node cli.js --help
```

The demo starts in English. Select **Calls 19–33** to inspect a three-step sequence that ran five times. Search for `router` to find a different loop. Choose **Français** or **Light theme** to change the view.

<details>
<summary>Desktop and mobile screenshots</summary>

<img src="docs/overview.png" width="68%" alt="Dark desktop session with selected calls and tool counts">
<img src="docs/mobile.png" width="23%" alt="French light theme with a filtered loop on mobile">

</details>

## Use your own session

1. Find one JSONL file in `~/.claude/projects/` or `~/.codex/sessions/`.
2. Drop it onto LoopLens. The limit is 256 MiB per file.
3. Select a loop to see one pass through the sequence. Check whether the agent was intentionally polling or repeating work.
4. Turn on **Include near matches** to group calls with small metadata changes. **Compare file** adds a baseline and shows the difference in repeat counts. Filters affect the list only.
5. Use **Save summary PNG** to share counts and the tool category timeline. The details panel can contain private command text, paths or patch contents. The export omits those details.

The app reads files in memory and makes no network requests. No API keys or packages are needed.

## What counts as a loop?

For `Read A → Run test → Read A → Run test`, LoopLens counts one loop and two repeated calls. A change in the arguments breaks the match. Object key order is ignored. Detected user prompts and malformed lines break sequences.

The detector looks for adjacent blocks of 1–12 calls. Starting at the leftmost match, it selects the longest complete run, favors shorter patterns on ties and skips the matched span. It considers Claude Code assistant tool_use blocks and Codex response_item function_call and custom_tool_call events. Other events, including tool results, are excluded from the timeline. Calls with the same ID are counted once.

A repeated call can produce a different result. Review the context before interpreting repeats as wasted work. For very long sessions the timeline samples one call per pixel. Category totals still include every call.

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

## Preview or host the website

Run the site build with Node.js 22 or later. It needs no dependencies.

```sh
npm run build:site
```

Open **site-dist/index.html** locally to preview the English site, or upload the contents of **site-dist/** to a static host such as GitHub Pages or Cloudflare Pages. Use **site-dist/** as the publish directory and **npm run build:site** as the build command if the host builds from the repository. All local links are relative, so the site works under a project path such as **/looplens/**.

The generated directory contains the English and French pages, screenshots and the standalone interactive demo. The browser performs the file analysis locally.

For a public deployment, set `LOOPLENS_SITE_URL` to the full site address, including its project path if any. The build adds canonical and social URLs for that address. It also uses the hosted preview images and absolute language alternates.
