# 18 Speed

Rules kept: Three.js + React Three Fiber kept; no LangGraph/LangChain (grep of `package.json`: false).

## Real numbers
| Source | Number |
|---|---|
| Prior pass record (`docs/missions/speed/after-c16-final-marks-390x844.json`; cloud Chromium SwiftShader, CPU 4x, 1.6 Mbps / 150 ms RTT, cold cache, not a real phone) | first UI **2,621 ms**; bootPerf 2,615 ms; marks APP_START 4,227 ms, PROVIDER_READY 4,332 ms, BOOTSTRAP_DONE 4,336 ms |
| This pass boot in cloud browser (390x844 iPhone profile) | `uiMs 3,772`, `usableMs 3,871` (< 4 s); navigation 708 ms; marks APP_START 3,162, PROVIDER_READY 3,199, BOOTSTRAP_DONE 3,199; 250 resources, 975 KB; 34 long tasks, blocked 5,760 ms total, 5,363 ms after usable; fps 4 (software) |
| This pass first buttons (last runs) | 3.0 s to Send/chat controls; top-bar Command Palette button appeared at 11.9 s once on a cold load (variance) |
| Renderer adaptation | automatic light renderer engaged on slow frames ("12 frames a second for 4 s"); stays light while fps stays low |

## What was kept from prior pass
- Lazy boot cuts, no Three idle loop, Earth kept, spatial workspace, crash sense; build 6.71 s; typecheck 37 s.

## Verdict
- **First usable UI under 4 s** in the measured cloud profile (2.6–3.9 s).
- **Not proven:** real iPhone 16e boot/lag/fps (no device here); fps 4 is the software renderer (SwiftShader), not a phone GPU; one cold load showed top-bar buttons at 11.9 s; 5.4 s of long-task blocking after usable remains a lag risk on slow devices. Keep the lightweight renderer; verify on real iPhone.
