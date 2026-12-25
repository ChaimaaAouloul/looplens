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
npm run browser
```

The tests load the app from disk in offline Chromium, import synthetic sessions and decode actual PNG downloads. They also serve the built site on a local project subpath to verify navigation, language switching and the embedded demo.

GitHub Actions also runs the same browser suite in Firefox and WebKit. To reproduce these checks locally with Playwright system dependencies installed:

```sh
npx playwright install firefox webkit
npx playwright test --browser=firefox
npx playwright test --browser=webkit
```

## Verify a release download

From the matching tag, run the following command with the path to the downloaded file. It compares every byte against the source build in memory and exits with an error if the download differs.

```sh
node build.mjs --check path/to/looplens.html
```

After building the site, run `npm run check:assets` to verify both the standalone file and the embedded demo.

To build `looplens-site.zip` for a release, run `python3 package-site.py` with Node.js 22 or later on your path. It rebuilds the site and archives its contents with fixed timestamps and permissions. Use the same `LOOPLENS_SITE_URL` setting when rebuilding an archive for comparison. Leave this variable unset for the portable release ZIP.

Run `python3 test_package.py` to verify archive contents, entry metadata and byte-for-byte reproducibility. The test builds in a temporary directory and runs separately from the Node suite in CI.

## Measure parser performance

Run `npm run benchmark` with Node 22. The first case streams 100,000 synthetic calls in a two-call pattern. The second places a 32 MiB tool result between two identical calls in 64 KiB chunks. The third streams 100,000 calls with changing timeouts and measures parsing plus near matching. All three run entirely in memory and report bytes consumed, malformed event counts and elapsed milliseconds.

Run `npm run benchmark:viewer` with Playwright Chromium installed. Two offline pages process 8 MiB each, one with 65,536 short calls and one with eight long calls. Each creates one loop. The first timer covers reading, UTF-8 decoding, parsing and exact matching. The second covers initial viewer updates and synchronous layout through the first height read. Browser startup, file generation and painting are outside the timers. Compare repeated runs on the same machine.

Each JSON line reports elapsed milliseconds for generating and decoding the stream, parsing, detecting loops and summarizing the result. Compare several runs on the same machine and Node version. Check counts before interpreting timing differences.
