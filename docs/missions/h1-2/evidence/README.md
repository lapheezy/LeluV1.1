# H1.2 evidence

| File | What it is |
|---|---|
| `runtime-sessions.json` | every browser run (A–F): server, method, observed values, interpretation |
| `tsc.txt` | `tsc -b --force` at the H1.2 commit |
| `lint.txt` | `oxlint` — 272 warnings / 3 errors, matching the H1.1 baseline |
| `production-build.txt` | `npm run build` (tsc + vite), `✓ built in 4.21s` |
| `full-suite.txt` | `npm test`, full suite |

Raw console logs are not committed: `.gitignore` excludes `*.log`, the same rule that kept H1.1's
logs out. The text captures above are the same bytes under an extension the repository tracks.

## What these files are not

- They are **not** device evidence. No physical iPhone or Android device exists in this environment;
  every mobile row in the acceptance matrix is BLOCKED.
- They are **not** GPU evidence. The container renders in software.
- They are **not** a deployment. `dist` was served statically on port 3004 for measurement only; the
  bundle itself self-reports "development".

## The one number to be careful with

`docs/missions/h1-1/evidence/restoration-measurements.json` records a 200-window restore at
**0.274 ms**. That is a pure-function cost measured in Node. In a browser the app boots in **~5 s**
before any window is visible. The two numbers are four orders of magnitude apart and describe
different things. Quoting 0.274 ms as "startup" or "reload" would be false; the browser figures in
`runtime-sessions.json` are the ones to use, with the VM caveat attached.

## How to re-check in a browser

1. Serve the app (`npm run dev`, or `./dist` behind any static server).
2. Open a **cold** page with a snapshot seeded through `addInitScript` (never in a live tab — the
   unload flush will overwrite it).
3. Count `[data-lelu-module-window]`. Two Browser ids means independent state restored.
4. Compare `lelu.browser.tabs.v1` and `lelu.browser.tabs.second` — they must hold different URLs.
5. Inspect `lelu.persistence.workspace.snapshot.current` after one save: `modules` and `browsers`
   survive; `theme`/`split`/`spatial`/`pendingOperations` currently do not.
