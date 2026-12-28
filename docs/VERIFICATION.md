# v0.2 preview verification

Checked on 2026-12-28 against the public v0.1 baseline and the [implementation checklist](V0.2-IMPLEMENTATION.md).

| Check | Observed result |
| --- | --- |
| Clean npm install, Node 24.24.0 | Passed using the existing dependency versions |
| `npm test` | 30 passing, including all 16 baseline cases. Covers synthetic VRM 1.0 bones and expressions, profile bounds, provider fixtures, task deduplication, stale events, acceptance, failures and subscriber order. |
| `npm run build` | Web assets, dependency notices and standalone HTML produced. Vite warns about the approximately 839 kB JavaScript chunk (211 kB gzip). Single-file offline delivery requires bundling the renderer and loaders. |
| TypeScript | A strict consumer example against the SDK declarations compiled with TypeScript 7.1.2 and @types/three 0.188.0. |
| Desktop Chromium 158, software WebGL, 1366 × 900 | Saved and reloaded settings, exported and reimported JSON, rejected malformed, oversized and extra-field imports, rendered markup as text, imported a generated triangle GLB, disabled absent expressions, reset the robot and exercised sample chat. |
| Provider and gateway | Disabled-key request produced a visible error. The request excluded offline history and local-only profile fields. Cross-origin and incorrect media types returned 403. Reload reset the provider. No paid calls. |
| Mobile Chromium emulation, 390 × 844 | Standalone HTML loaded with zero additional requests. Chat, profile application with storage blocked, review, acceptance and failure passed. Checked horizontal overflow at 320, 390, 850, 851 and 1024 px. |
| Packaging | Reviewed the tracked tree and npm dry-run inventory. The private package includes package metadata, README and source modules. No character files, personal work data, real credentials or voice assets were included. |

## Reproduce

```sh
npm ci
npm test
npm run build
npm pack --dry-run
python3 scripts/browser-qa.py
```

Browser checks require Python 3.9+, Playwright for Python and its Chromium binary or a compatible `CHROME_BIN` executable. The harness uses port 4197 and clears the server key. It generates a synthetic GLB locally. Optionally set `SEI_TEST_MODEL` to a trusted self-contained GLB or VRM outside the repository.

The desktop and mobile screenshots show the procedural test model. Browser emulation cannot verify physical iOS or Android performance or installed voice playback. Live Grok connectivity and billing, real agent execution, production NERI rigging, hair, garments and model rights remain unverified.
