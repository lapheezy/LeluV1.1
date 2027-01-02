# 01 Disk and cleanup

## Measured before cleanup
- `/workspace` disk: 32G total, 17G used, 15G free (54%).
- Install for this pass: `bun install --frozen-lockfile` (958 packages), then typecheck and build.
- Workspace checkout was about 12G before install; the shared git dir `/workspace/repo.git` is 7.0G (history).

| Item | Size | Verdict | Action |
|---|---:|---|---|
| `node_modules/` | 993 MB | rebuildable build need | removed at end |
| `$HOME/.bun` (package cache) | 28 MB at removal (983 MB while install ran) | cache, rebuildable | removed at end |
| `dist/` (build output) | 76 MB | build output, rebuild with `bun run build` | removed at end |
| `$HOME/.npm` | 48 MB | cache | removed at end |
| `/tmp` logs, tool sweep JSON, test logs | ~13 MB | temp | removed at end |
| `.lelu-runtime/` | 2 MB | runtime state made by the local server | removed at end |
| `$HOME/.cache` | 8 KB | small cache | left |
| Chromium/Playwright downloads | none found (`$HOME/.cache/ms-playwright` absent); cloud browser used instead | – | – |

**Actual result: 1,145 MB freed** (used 17,246 → 16,101 MB of 31,950 MB; free 14,688 → 15,833 MB). Full breakdown in [01b-space-freed.txt](01b-space-freed.txt). After cleanup `node_modules`, `dist`, `.lelu-runtime`, `$HOME/.bun`, `$HOME/.npm` are gone; both local servers stopped.

## Kept on purpose
- Every source file, reference photo, proof picture (including the 79 new screenshots, 34 MB), journal and playbook.
- Runtime-modified files not ours: `leluverse/assets/characters/lelu_character/generation_logs/events.ndjson` and untracked `manifests/live-state.json` (made by the app while it ran) — left as they are.
- Duplicate pictures: 8,767 hashed files (>20 KB) gave 286 groups, 426 redundant files, 369.6 MB (mission h1-59 248 MB, leluverse characters 63.2 MB, artifacts/foundry/m25c 14.6 MB). **Not deleted** (tracked art; needs a reference check first). See [10](10-assets-and-media.md).
- Git history: no rewrite, no force-push. Remote repo size 7,767,100 KB (~7.4 GiB) stays; deleting branches frees refs, not history.

## Pass 2 cleanup (2027-01-02, same day)
- Installed for the full suite and browser runs: `node_modules` 1,210 MB, `.lelu-engineering/shared/venv` 1,349 MB, Playwright Chromium `$HOME/.cache/ms-playwright` 656 MB, browser libs in `/tmp/lelu-browser-libs` 35 MB, `dist` 76 MB.
- After all runs: stopped servers on 3000 and 4173, removed `node_modules`, `dist`, the venv, Playwright browsers, `/tmp/lelu-browser-libs`, `/tmp` sweep/boot/test outputs, `.lelu-runtime`, `$HOME/.bun` and `$HOME/.npm`.
- Disk: used 19,634 MB → **16,525 MB** of 31,950 MB; free 12,301 → **15,410 MB** (**3,109 MB freed**).
- Kept: runtime-made `events.ndjson` (modified) and `manifests/live-state.json` (untracked), untouched; `.lelu-engineering/shared` empty folder left (gitignored).

## Build and run checks
- Pass 1: `bun run typecheck` exit 0; `bun run build` exit 0 (6.71 s).
- Pass 2: `bun run build` (tsc -b + vite build) exit 0 after the palette change (4.83 s idle, 37.50 s under 4-browser load).
- Local servers on port 3000 and 4173, `/healthz` OK, crash sense calm; all stopped before cleanup.
