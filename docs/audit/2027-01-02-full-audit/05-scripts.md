# 05 Scripts

Tracked under `scripts/`: **638** files. Top folders: `scripts/` root 232, `asre` 46, `foundry` 36, `blender` 32, `h1-38` 17, `evolution` 16, `avatar` 16, `perception` 14, `landing` 12, `home` 10.
`scripts/proof/`: 4 tracked files, including `tools-sweep.mts`, `ui-sweep.mjs`, `boot-and-crash.mjs`.

## Verdicts
- **Used (proof harness):** `scripts/proof/tools-sweep.mts` (fixed in this pass), `ui-sweep.mjs`, `boot-and-crash.mjs`.
- **Used (tools/build):** scripts referenced by the 45 `package.json` scripts.
- **Broken (fixed):** `tools-sweep.mts` waited on the first `services:PENDING` step forever (see report 07). Fixed to `.at(-1)`; 4 shards exit 0 in ~5 s each.
- **Dead/one-off:** mission helper scripts under h1-*, evolution, perception, blender were not each executed in this pass — open; many are old mission runners, not called by the app.
