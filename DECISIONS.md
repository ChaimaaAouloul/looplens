# Engineering decisions

## 2026-12-24

- Work directly on main after local checks per the requested workflow. Count commits after ba03eea separately from the original project.
- Use generated fixtures with invented identifiers and commands. Never include personal session data in tests or screenshots.
- Browser tooling is development-only. The runtime must work from disk without fetching assets.
