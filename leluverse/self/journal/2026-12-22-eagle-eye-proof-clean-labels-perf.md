---
date: 2026-12-22
title: "Eagle Eye proof pass: clean build stamp, world labels out of the UI band, slow-desktop lean scene, full phone readout"
by: Freebuff
commits: ["044c29ba", "ef2f83c0", "f554f89b", "88304025"]
playbooks: ["h1-60-clean-stamp-ui-band-proof"]
---

Starting point: branch `freebuff/eagle-eye-core` at `d201a6ca` (Eagle Eye Core, 33 nodes in 5 layers, real panels, one world WebGL context).

Faults found by Heru on the previous proof pass:
1. Every proof shot showed `LÉLU d3c54ad+dirty`, cached from a dev server started before the commit on a modified tree. The pictures did not prove the pushed commit.
2. On desktop the 3D portal labels "Governor galaxy" and "Genesis Studios" drifted behind the composer bar and the Eagle Eye Core panel.
3. Desktop was measured at 136 draw calls, 111,634 triangles and 1 fps at 1024×659. The full cosmos layer stack only shrank on narrow screens (`phoneBudgetActive()`), so a slow wide desktop kept the full cost.
4. The phone "now" line and filter count were clipped or squeezed at 360×780 and 390×844.
5. The layout proof needed live DOM numbers at 390×844, 360×780, 430×932 and 1024×659.

What was changed:
- **World label guard** (`src/app/scene/genesis/worldLabelGuard.tsx`): a read-only wrapper around drei `<Html>` world labels (spatial portals, room labels, galaxy/core/agent labels in `CosmosLayer`, room/object labels in `CosmosRooms3D`). On a 60 ms rAF check it measures the label rectangle against the header strip (top row + live readout/filter bottom + 8 px), the composer strip (bottom 195 px on ≤720 px, bottom 285 px on wide) and the live rectangles of `[data-testid="eagle-eye-core-panel"]` and `[data-testid="eagle-eye-panel"]` (+8 px). While overlapping any band, the label gets `visibility: hidden` and `pointer-events: none`; it returns when clear. No camera, scene or label content change.
- **Slow-desktop lean scene**: `phoneBudgetActive()` now also becomes true once the measured render profile leaves `full`, and stays true for the page (a desktop that measured slow keeps the low scene instead of thrashing back). `GenesisRenderer` and `GenesisController` subscribe to `useRenderProfile()` so the existing low-geometry branches re-render, `usePhoneBudget()` also listens to the manager, and `CosmosLayer` is unmounted on lean desktops exactly as it already is on phones. `AdaptiveQuality` allows a lean wide desktop to drop its drawing buffer to DPR 0.6 (floor 0.75 for narrow phones is unchanged). A capable desktop never leaves `full` and keeps the full scene. Camera feel, Earth core body (same TestPlanet/Earth), hidden captions and phone budget are untouched.
- **Full phone readout**: the readout is two rows — "Eagle Eye" + chevron on row one, the now text full-width on row two with normal wrapping (no ellipsis, no line clamp). The filter stays top-aligned (`align-items: flex-start`). The filter count gets `flex-shrink: 0`, `min-width: max-content`, tabular numerals and `white-space: nowrap`. A `ResizeObserver` on the readout publishes its live bottom; Eagle Eye panels start at `max(122, readoutBottom + 10)` with a matching `max-height`, and node/marker suppression (`inChrome`) starts below that same bottom, so a long real now line (e.g. a running self-study title) reads in full and pushes the panel down instead of covering it.
- **Proof stamp process**: build stamp comes from `plugins/buildInfo.ts` read once at Vite start. Proof shots are now taken only after the code commit, with a clean tracked tree and a freshly restarted dev server, so the footer shows the pushed code commit with no `+dirty`.

Verification so far (cloud VM, Chromium, ANGLE Intel UHD, dev build):
- `npx tsc -b --force` exit 0; `tests/eagle-eye-architecture.test.ts` + `tests/self-awareness.test.ts` 14 pass, 0 fail.
- Desktop 1024×659, steady state after the manager measures slow: profile balanced/light, DPR 0.6 (buffer 614×395), 52–61 draw calls, 17,656–20,616 triangles, **fps 4–12 (mostly 6–10)** versus 145–189 calls, 112k–125k triangles and 1 fps before. Before the lean switch the initial full scene measured 134–189 calls, 112,562–125,702 triangles at 1 fps. (The slow first samples are the measurement that triggers the switch.)
- Real portal labels under the composer at 1024×659 before the lean switch: "◈ Governor galaxy" at y 344–410 and "◈ Conversation" at y 334–399 (composer strip starts at y 374, input top y 398). Both guard wrappers reported `visibility: hidden`.
- 390×844, live long now line "Running · Self-study: What does src/core/AIProviderRegistry.ts contribute to src/core/RegisterAIProviders.ts?": now client = scroll = 174×60 (4 lines, full), readout 12,62 216×86 (bottom 148), count "11/11" client = scroll = 41×13, filter 142×40 at y 85 (top-aligned after the last tweak), panel 36,158 342×388 (bottom 546) vs composer input top 675 → 129 px clear.
- 360×780, live long now line "Running · Self-study: What does src/core/model/BrokerTransport.ts contribute to src/core/RegisterAIProviders.ts?": now client = scroll = 144×90 (5 lines, full), readout bottom 178, count "10/10" client = scroll = 41×13, panel 36,188 312×312 (bottom 500) vs composer input top 611 → 111 px clear.
- 1024×659, clean base: readout 12,62 863×41, now "Waiting · Engineering" client = scroll = 821×15, count "9/9", panel 36,122 360×257 (bottom 379) vs composer input top 398 → 19 px clear.
- Phone budget is unchanged for narrow screens (same low branches as before; no new layer, context, camera or agent).

Follow-up fixes in this same pass:
- `src/app/BuildStamp.tsx`: the footer stamp was 408 px wide in `white-space: nowrap` and clipped at 360/390. Font size is now `clamp(6.8px, 2vw, 9px)`, so the full label fits at 360 (331 px box, scroll = client), 390 (357 px), 430 (391 px) and desktop (408 px).
- `AdaptiveQuality.tsx`: the 0.6 DPR floor is only for a wide lean desktop; narrow viewports (≤720 px) and mobile keep `DPR_MIN` (0.75 on mobile).
- `worldLabelGuard.tsx`: added `WorldSvgLabelShield`, mounted in `EagleEyeOverlay`. Every 120 ms it hides SVG world labels (`svg text`) and leaf `.lelu-visual-interface` HUD text that overlap a fixed UI band, an open Eagle Eye panel, or any visible button, and restores them when clear. This removed the last 8 (360) and 4 (1024) live-DOM text-behind-button hits found by the proof check.
- Final clean proof build: code commit `88304025` (pushed), tracked tree clean, Vite restarted at 18:05:47 UTC, log `[build] LÉLU 8830402 on freebuff/eagle-eye-core`. All 15 `eagle-core-*` shots retaken at stamp `LÉLU 8830402 · freebuff/eagle-eye-core · development · built 2026-12-22 18:05Z` (no `+dirty`). A later evidence-only commit adds the PNGs and `proofs/eagle-eye/README.md`; code is unchanged.
- Final numbers: 390×844 36 calls/15,064 tris/fps 7–17, now 174×75 = scroll, count 41×13, panel bottom 561 vs input 675 (113 clear), overlaps 0; 360×780 37 calls/15,592 tris/fps 6–12, panel 500 vs 611 (111 clear); 430×932 37 calls/15,288 tris/fps 5–10, panel 602 vs 763 (161 clear); 1024×659 52–56 calls/17,656–18,784 tris, DPR 0.6 (614×395), fps 4–13 (final 10), panel 379 vs input 398 (19 clear), overlaps 0.

Known limits:
- The VM GPU/ANGLE is the bottleneck; the lean desktop reaches 6–12 fps, not 60. On a capable desktop the profile never leaves `full`, so the full scene stays.
- The low scene composes fewer leaves and skips portals/deep cosmos on a measured-slow desktop; that is the intended trade for frame rate.
- A full clean-stamp proof retake and final phone fps numbers are recorded in the proof commit that adds the shots.

Files: `src/app/scene/genesis/worldLabelGuard.tsx`, `phoneBudget.ts`, `AdaptiveQuality.tsx`, `GenesisController.tsx`, `render/GenesisRenderer.tsx`, `cosmos/CosmosLayer.tsx`, `cosmos/CosmosRooms3D.tsx`, `eagleEye/EagleEyeOverlay.tsx`, `spatial/SpatialPortals.tsx`, `src/app/BuildStamp.tsx`; this journal; `leluverse/self/playbooks/h1-60-clean-stamp-ui-band-proof.json`.
