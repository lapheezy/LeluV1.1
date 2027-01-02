# 08 Screens, buttons, actions — iPhone 16e profile 390x844

Profile: viewport 390x844, DPR 3, touch, iPhone UA, Chromium (local headless, software GL), server on `http://127.0.0.1:3000` serving the production build with the speed fix. Harness: `scripts/proof/ui-sweep.mjs` (exhaustive sweep, no 5-control cap).

## What the sweep does
- Opens every entry of the palette list (the app's own list of screens) plus Home, presses every visible control it can reach, and records for each: changed something / quiet (no visible effect) / covered (could not be tapped when tried, usually because an earlier press changed the overlay) / failed (page stopped answering, a recovery boundary appeared, or a page error was thrown). Destructive "Clear conversation history" is now filtered out by the harness and named as skipped.
- Harness fixes this pass: `openPalette` waits until the command list has ≥ 10 buttons before extracting/using it (the palette shows its input first and fills the list a moment later; before the fix the list looked empty); `--only "<label>"` lets one screen be re-tested alone.

## Results — main run, 5 shards in parallel
- List: **70 entries** = Home + 69 palette labels; after removing 1 destructive entry = **69 safe screens** (Home + 68 palette entries).
- **65 screens PASS in the parallel run**; **5 screens failed to open/load during heavy 4-way parallel load** (3 × 30 s page-load timeout; 2 × palette option not found in time): `Open execution logs`, `Open Video workspace`, `Layout: Y2K Aqua`, `Layout: Swiss International`, `Show earthquakes on Earth`.
- **All 5 failed screens re-ran alone with `--only`: all 5 PASS** (0 failed): execution logs 16 pressed, Video workspace 16, Y2K Aqua 5, Swiss International 3, earthquakes 3. The failures were load timing in the harness, not screen faults.
- **Controls pressed:** 310 in the main run (295 changed something, 15 quiet, 0 press-caused failures on passing screens) + 43 in the 5 re-runs (all changed something) = **353 presses, 0 press-caused crashes, page errors or freezes**.
- **Beyond the old 5-per-screen cap:** 11 screens pressed more than 5 controls; the highest was **Neural Map: 31 pressed (24 changed, 7 quiet, 12 covered)**, device capabilities 17, execution logs 16, Video workspace 16. 6 heavy screens hit the 150 s per-screen time cap.
- **Quiet controls (no visible effect, for a person to judge):** 15 on passing screens (plus 13 in the last shard's detail), mostly `Retry microphone (chat-universe)` and `Try again` on screens with nothing failing, and already-active states. Examples in `data/ui-sweep/report-last-shard.json`.
- **Not pressed / covered:** **2,441 controls could not be tapped when tried** (covered by an overlay or gone after an earlier press changed the screen) — e.g. layout screens show 2–3 pressed then 30+ covered, and Home shows 2–3 pressed then 32 covered. So the sweep no longer stops at 5 by design, but it does **not** yet press every safe control on every screen: after one control opens an overlay/navigates, the rest are covered. Next step: reopen the screen (fresh context) before each remaining control.
- **Destructive entry:** in the fast parallel run `Clear conversation history` was opened once in a fresh ephemeral test browser profile (no stored conversation; nothing of Heru's touched). The harness now filters that entry out and never opens it; it is named as skipped.

## Controls and evidence
- Per-shard logs and summary rows: `data/ui-sweep/shard-1..5.log`, `data/ui-sweep/screens.json`, `data/ui-sweep/rerun-a..e.log`, `data/ui-sweep/report-last-shard.json`.
- Earlier pass evidence kept: `shots/screens/*.png` (79 pictures including 33 layouts, desktop home) and `data/ui-sweep-iphone.json`.
- Home (new run): 2 pressed, 2 changed something, 0 quiet, 32 covered, 0 failed in 55 s.

## Verdict
- **All 69 safe screens open and answer**; **353 presses** recorded with **0 press-caused failures**; 5 load/open failures seen only under parallel saturation were proven to pass alone.
- **Not fully exhaustive yet:** 2,441 controls were covered/unreachable after a press changed the screen, 6 screens were time-capped, and 15 quiet controls need a person's judgment. Next step in 19.
- **Top-bar Command Palette button** now mounts with the first buttons (no idle gate, eager small chunk) — see 18.
