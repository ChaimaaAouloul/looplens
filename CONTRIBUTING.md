# Contributing to LoopLens

Open index.html directly to run the app. Use Node.js 20 or newer for the checks. No install step is required.

```sh
node --test test.js
node build.mjs
```

The build creates a portable looplens.html with all scripts embedded. Edit the source files and leave the generated file out of commits.

## Pick a first contribution

- **Small UI change — singular labels.** Show “1 call” and “1 loop” when the corresponding total is one. Check the demo and a two-call repeat.
- **New format — another agent log.** Start with a minimal synthetic session matching a documented export. Link the format reference in the PR. Map tool invocations to the same fields as `parseSession` and test that a user prompt interrupts a repeat.
- **Visualization — improve the timeline.** Make tool categories distinguishable in grayscale. Check both themes, the zoomed view and the PNG at mobile width.

See the [roadmap](ROADMAP.md) for more tasks. Check open issues and pull requests before starting to avoid duplicating work.

## Submit a change

1. Fork the repository and create a branch for one change.
2. Add a small regression case in test.js for parser or detector changes. Use invented events, commands and paths throughout. Real session logs may include private data.
3. Run the checks. For UI changes, try both the demo and an empty file.
4. Open a pull request explaining the behavior before and after, how you verified it and any limitations. Use the demo for screenshots.

Keep file processing local. The browser app should continue to open directly from disk with no network or installation.

## Reproduce an API log bug

Start with a fresh JSONL file and invent the prompt, paths, arguments and IDs. Keep one complete response object or stream event on each line. Preserve only the shapes and relationships needed for the bug. For example, give a completed stream item and its final response entry the same call ID when testing deduplication. Give separate calls different IDs.

Use the [OpenAI Responses stream sample](examples/openai-responses.jsonl) as a starting point. Run the synthetic file through the same mode that showed the bug, then include the command and the expected and actual counts in the issue. JSON output reports counts without including tool inputs.

```sh
node cli.js --json examples/openai-responses.jsonl
```

## Browser checks

For development checks, use Node 22 or newer and install the pinned dev dependencies. The app itself remains dependency-free.

```sh
npm ci
npx playwright install chromium --only-shell
npm run build:site
npm run browser -- --output=test-results/chromium
```

The tests load the app from disk in offline Chromium, import synthetic sessions and decode actual PNG downloads. They also serve the built site on a local project subpath to verify navigation, language switching and the embedded demo.

GitHub Actions also runs the same browser suite in Firefox and WebKit. To reproduce these checks locally with Playwright system dependencies installed:

```sh
npx playwright install firefox webkit
npx playwright test --browser=firefox --output=test-results/firefox
npx playwright test --browser=webkit --output=test-results/webkit
```

Playwright clears its output directory at startup. If you run engines concurrently, give each one a separate directory as shown above. A run using the default `test-results/` directory can delete another browser’s temporary viewer between copying it and opening it, causing a file-not-found error. Run `npm run check` separately because it rebuilds the site and uses the default directory.

## Verify a release download

For a check without Git, open the [v0.17.0 release](https://github.com/ChaimaaAouloul/looplens/releases/tag/v0.17.0) and download both **Source code (zip)** and **looplens.html**. Extract the ZIP beside the HTML file. With Node.js 22 or later, run these commands from the download directory.

```sh
cd looplens-0.17.0
node build.mjs --check ../looplens.html
```

A successful check exits silently with status 0. This checks that the viewer matches the source you downloaded. For other versions, use the source and viewer from the same release and adjust the folder name.

To verify the entire portable website, download **looplens-site.zip** from the same release beside **looplens.html**. From the extracted source directory, use Python 3 and Node.js 22 or later. In a POSIX shell, run these commands to rebuild the ZIP with portable defaults and compare it byte for byte.

```sh
unset LOOPLENS_SITE_URL
python3 package-site.py
cmp looplens-site.zip ../looplens-site.zip
```

For a manual check, extract the downloaded site ZIP and open its **looplens.html** offline. Load **examples/openai-mcp.jsonl** and expand **Import details**. Append `#fr` to the viewer URL and press Enter. Confirm that the replay on line 3 still points to call 1 on line 2. Choose **Retrouver l’appel initial du premier doublon** and check that the matching loop receives focus. Go Back to see the same import in English.

To check which loop receives focus when two loops start on the same line, load **examples/chat-replay.jsonl**. In **Import details**, confirm that the first duplicate on line 2 points to call 3 on line 1. Press Enter on **Find the first duplicate’s original call**. Keyboard focus should move to **Calls 3–4**.

To check a logged Copilot name, load **examples/copilot-mcp.jsonl** and search for `workspace_view`. Confirm that the trace shows line 2, pass 2 in both exact and near modes.

From the matching tag, run the following command with the path to the downloaded file. It compares every byte against the source build in memory and exits with an error if the download differs.

```sh
node build.mjs --check path/to/looplens.html
```

After building the site, run `npm run check:assets` to verify both the standalone file and the embedded demo.

To build `looplens-site.zip` for a release, run `python3 package-site.py` with Node.js 22 or later on your path. It rebuilds the site and archives its contents with fixed timestamps and permissions. Use the same `LOOPLENS_SITE_URL` setting when rebuilding an archive for comparison. Leave this variable unset for the portable release ZIP.

Run `python3 test_package.py` to verify archive contents, entry metadata and byte-for-byte reproducibility. The test builds in a temporary directory and runs separately from the Node suite in CI.

### Maintainer checklist

- [ ] Confirm the release tag points to the tested commit and GitHub Actions passed for that SHA. Start from a clean checkout of the tag with Node 22, Python 3 and the browser dependencies above.
- [ ] Run the commands below with the portable site defaults. Stop on any failure.

```sh
set -e
unset LOOPLENS_SITE_URL
npm ci
npm run check
npx playwright test --browser=firefox
npx playwright test --browser=webkit
python3 test_package.py
python3 package-site.py
npm run check:assets
```

- [ ] Before publishing, extract the local archive into a fresh directory and run the keyboard walkthroughs with network access blocked by the verifier.

```sh
preview="$(mktemp -d)/LoopLens 100% hors ligne # démo"
unzip -q looplens-site.zip -d "$preview"
node verify-package.js "$preview"
```

The verifier searches both guides using Unix and Windows sample paths. In the recovery exercise, the Down Arrow key changes the session error while focus stays on the selector. Tab and Enter move focus to source lookup. With 21 malformed records, End reaches error 20 and Home returns to error 1. If any check fails, rerun it against a freshly extracted build after fixing the source.

- [ ] After publishing, download both assets from that exact release into a separate directory. Keep the local builds for comparison.
- [ ] Set `downloads` to the directory containing the two published files. Check the standalone viewer, ZIP bytes and embedded viewer against the tagged build.

```sh
set -e
node build.mjs --check "${downloads:?Set downloads first}/looplens.html"
cmp looplens-site.zip "$downloads/looplens-site.zip"
unzip -p "$downloads/looplens-site.zip" looplens.html | cmp looplens.html -
```

- [ ] Extract the downloaded ZIP and run the offline package verification from the tagged source checkout. It follows the keyboard walkthrough from each guide with network requests blocked, checks the desktop and mobile screenshot dimensions, imports the Copilot sample in both embedded demos, checks every sample download from both guides and compares every sample’s offline viewer export with the CLI in exact and near modes.

```sh
site_check="$(mktemp -d)/LoopLens 100% hors ligne # démo"
mkdir -p "$site_check"
unzip -q "$downloads/looplens-site.zip" -d "$site_check"
node verify-package.js "$site_check"
```

## Compare offline and CLI reports

From the repository root, run the following commands with Node 22.

```sh
node build.mjs
node cli.js --loops examples/copilot-sdk.jsonl
```

Open the built **looplens.html** from disk, import **examples/copilot-sdk.jsonl** and choose **Save loops JSON**. Compare the download with the command output. The four calls produce one loop with two repeats, four seconds and source lines 2, 4 and 6. The user message on line 8 separates the final call.

For an automated byte comparison with Playwright Chromium installed, run the following test. It also covers near matching and checks that the download omits the sample path.

```sh
npx playwright test -g "offline Copilot SDK downloads"
```

## Measure parser performance

Run `npm run benchmark` with Node 22. The first case streams 100,000 synthetic calls in a two-call pattern. The second places a 32 MiB tool result between two identical calls in 64 KiB chunks. The third streams 100,000 calls with changing timeouts and measures parsing plus near matching. All three run entirely in memory and report bytes consumed, malformed event counts and elapsed milliseconds.

Run `npm run benchmark:viewer` with Playwright Chromium installed. Two offline pages process 8 MiB each, one with 65,536 short calls and one with eight long calls. Each creates one loop. The first timer covers reading, UTF-8 decoding, parsing and exact matching. The second covers initial viewer updates and synchronous layout through the first height read. Browser startup, file generation and painting are outside the timers. Compare repeated runs on the same machine.

The lookup page imports 50,000 pairs of calls with distinct paths. The lookup timer covers submission, rendering the final page and moving focus to calls 99,999–100,000. After returning to the first loop, the benchmark times the jump to the only untimed repeat and checks that both paths focus the same final result. After sorting by estimated tokens, `sortedChecksMs` times 100 call-position checks spaced 1,000 calls apart, including feedback updates. Sorting and page rendering fall outside that timer. Another submission verifies that the sorted view focuses the same pair. The last call (100,001) has no partner. `firstMissMs` measures the first unsuccessful lookup, including the check for a near match and the feedback update.

The near-match benchmark measures parsing and the subsequent near-match scan separately on two 100,000-call logs with zero exact repeats. Distinct paths should produce no suggestion. Pairs with changing timeouts should produce 50,000 near matches and reveal the suggestion. Input generation and rendering are outside both timers.

The alias benchmark opens separate offline pages for exact and near matching so each starts with an empty cache. Both use one loop of 100,000 Copilot MCP calls without retry metadata. `firstAliasMissMs` measures the first unsuccessful search, including alias collection. `cachedAliasMissesMs` measures 100 more unsuccessful searches, including input handling and result count checks. Both exclude import, mode changes and painting. The benchmark then checks that an alias used only on the final pass still finds the loop.

The timing benchmark generates 25,000 four-call loops split evenly between complete, partial, reversed and absent timestamps. Each timer includes changing the filter and forcing layout. The first filter populates the estimate cache. Later filters reuse it. The benchmark checks the result count for each choice and after clearing the filter.

The comparison benchmark loads 100,000 calls and a 50,000-call baseline. It times the Save loops JSON click through download completion, including browser automation overhead. It then checks both loop counts and the repeat delta outside the timer.

Each JSON line reports elapsed milliseconds for generating and decoding the stream, parsing, detecting loops and summarizing the result. Compare several runs on the same machine and Node version. Check counts before interpreting timing differences.
