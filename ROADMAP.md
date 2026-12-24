# LoopLens roadmap

Work from the first open item. Track partial milestones and blockers in PROGRESS.md.

- [x] Reliability — isolate sessions and prompts, stream large inputs, bound rendering, exercise malformed and realistic synthetic traces, validate downloaded PNG pixels offline.
- [x] CI — lint, test and run real browser checks for every push.
- [x] Analysis engine — near matches, estimates, CLI comparison, OpenAI Chat and Anthropic Messages.
- [x] Analysis UI — expose estimates, near matches, comparison, filters and search.
- [x] Interface — responsive navigation, keyboard operation, contrast, light and dark themes.
- [x] Localization — English default and French switch, including dynamic states.
- [x] Documentation — English quick start, demo GIF, screenshots and GitHub rendering checks.
- [x] Community — templates, first issues, changelog and tagged release. Metadata blocked on GitHub Administration permission.
- [x] Launch — five local drafts for owner review.
- [x] Validate downloaded release, CLI and offline behavior against generated large traces.
- [x] Bound parser memory for huge tool arguments and handle line-level rollback.
- [x] Improve responsiveness and input cancellation for high call counts.
- [x] Cross-browser compatibility and keyboard navigation checks.
- [x] Ship a tested WebKit-compatible patch release.
- [x] Verify parser behavior with generated reference cases and mixed input formats.
- [x] Test keyboard focus and contrast with automated accessibility checks.
- [x] Preserve filters and warnings when switching language or matching mode.
- [ ] Show variable arguments for near matches so users can inspect differences.
- [ ] Give users a way to cancel imports and clear private data.
- [ ] Check large generated inputs and output parity across CLI and app.
- [ ] Reconcile final test, commit and star counts.
