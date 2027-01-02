# 18 Speed

Rules kept: Three.js + React Three Fiber kept; no LangGraph/LangChain (`package.json` grep false).

## The 11.9 s top-bar button: cause and fix
- **Cause:** both `GenesisCommandPalette` mounts in `src/app/scene/genesis/GenesisInterface.tsx` were gated on `dockStage >= 2`. `dockStage` advances through `requestIdleCallback`-style idle work (`scheduleIdle` in `src/core/runtime/idleWork.ts`). While the first frames were busy, idle callbacks were starved, so the palette (including its top-bar pill and ⌘K listener) did not mount until long after the other buttons — the recorded 11.9 s cold load.
- **Fix 1:** removed the `dockStage >= 2` gate from both palette mounts; the palette and its Ctrl/⌘K listener now mount with the interface.
- **Fix 2:** the palette was still a `lazy()` chunk (9.5 KB raw / 3.5 KB gzip), so under a slow CPU/network the pill waited for a second fetch wave: measured 6.27 s under 4× CPU + LTE while first buttons painted at 1.24 s. Made `GenesisCommandPalette` a static import of `GenesisInterface.tsx`; the pill now paints at **5.12 s** with the usable composer (**5.17 s**) in the same throttled probe, first buttons at **1.22 s**.
- Behaviour verified in the throttled-browser probe: one pill, Ctrl+K opens the palette (list loads), Ctrl+K again closes it, Esc closes it; no duplicate listener problem.

## Real numbers
| Source | Number |
|---|---|
| Earlier record (`docs/missions/speed/after-c16-final-marks-390x844.json`, cloud Chromium, CPU 4×, 1.6 Mbps / 150 ms, cold cache, not a real phone) | first UI **2,621 ms**; bootPerf 2,615 ms; marks APP_START 4,227, PROVIDER_READY 4,332, BOOTSTRAP_DONE 4,336 |
| Earlier cloud profile in audit pass 1 | first UI **3,772 ms**, usable **3,871 ms** (< 4 s); 250 resources, 975 KB; 34 long tasks, blocked 5,760 ms (5,363 ms after usable) |
| **This pass, local throttled Chromium** (`boot-and-crash.mjs`, iPhone 16e profile 390×844 DPR 3 touch, CPU 4× slower, LTE 12 Mbps / 70 ms RTT, cold cache, 3 runs; `data/boot-and-crash.log`, `data/boot-and-crash.json`) | first buttons **1,233 / 1,210 / 1,206 ms**; **usable box 5,141 / 5,314 / 5,170 ms** (median **5,170 ms**); warm usable median **1,135 ms**; blocked work 166–259 ms before, **55–66 ms after usable**; 250 requests, 1,955–1,957 KB before usable; 0 page errors |
| Local throttled single probe after the eager palette import | first button **1,219 ms**, palette pill **5,124 ms**, usable **5,171 ms** |
| `boot-and-crash.mjs` verdict this pass | **exit 0**; all 5 live crash checks pass (frozen-screen, failing-server, burst-of-errors, memory-leak, killed-session) |

## Honest read of the 4 s target
- **11.9 s fault fixed:** the top-bar palette pill is no longer gated on idle work; it now paints with the first usable UI, and first buttons are at **1.2 s**.
- **Under 4 s was recorded earlier in the cloud profile (2.6–3.9 s) but is NOT reproduced in this sandbox's harsher local profile:** cold usable median is **5.17 s** here. Cause seen in the resource timeline: the page loads **250 requests, 238 of them JS chunks (~1.9 MB uncompressed)** before the composer appears, over 6 connections at 70 ms RTT; the main `index` chunk alone is 802 KB served uncompressed by `server.ts`. Blocking after usable is small now (≤ 66 ms).
- **Next step to reach < 4 s on that profile:** cut the number of startup JS chunks / merge small chunks (or serve gzip/brotli + HTTP/2), then re-run `scripts/proof/boot-and-crash.mjs`; verify on the real iPhone 16e (this VM has no phone/Safari; `fps` was null in this headless run, software GL not a phone GPU).
- Lightweight renderer adaptation, no Three idle loop, and lazy boot cuts from pass 1 remain in place.
