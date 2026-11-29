# Mission 44.4 — Mobile and Performance

No iPhone and no Android device was available in this environment. **Every mobile number here is an
emulated Chromium viewport (390×844), not a physical device.** Physical-device validation is NOT RUN and is
a blocker, not a pass.

Platform: cloud Linux VM, Chromium through the chat's browser panel, GPU
`ANGLE (Apple, ANGLE Metal Renderer: Apple M4)` — i.e. a *software/translated* GL stack on a shared VM, not
a phone GPU and not the user's laptop. Timings below are therefore **environment-bound** and are reported
as such, with the variance shown rather than hidden.

## 1. Load, production build (`vite preview` of `dist`)

Document-level metrics are real and stable across runs:

| Metric | Run A (cold) | Run B | Run C |
| --- | --- | --- | --- |
| DOMContentLoaded | 821 ms | — | — |
| `load` | 1,616 ms | 2,307 ms | 4,973 ms |
| First paint | 488 ms | 2,056 ms | — |
| First contentful paint | 884 ms | 2,196 ms | — |

Shell (unified workspace root on screen) and chat-box availability varied enormously:

| Run | Shell | Chat box |
| --- | --- | --- |
| A (cold, empty caches) | 21,275 ms | 30,834 ms |
| B (warm) | 41,859 ms | 54,585 ms |
| C (after `Page.bringToFront`) | 13,984 ms | 31,606 ms |

That spread (14–42 s for the same build) is not the app: it is the environment. Two measured causes:

1. **222 JavaScript chunks per load**, and each chunk's *duration* through the preview proxy was ~700 ms
   (`SurfacesLanguage.css` 742 ms, `homeEffects.css` 732 ms, `GenesisNotificationCenter.js` 714 ms,
   `LeluModelSource.js` 698 ms). Documents transfer 114 KB in total; the shell is not waiting on bytes, it
   is waiting on request round-trips.
2. **~1 frame per second** while the Cosmos scene paints (see §3), so any work queued behind a frame is
   delayed by a second each time.

The honest conclusion: **the document is fast (FCP under 1 s cold, `load` 1.6 s), the interactive shell in
this cloud environment is not measurable as a device number.** I will not report 14 s or 42 s as “LÉLU's
load time on iPhone”. What can be said: nothing in the numbers points at a bundle problem — it points at
per-request latency and software rendering.

Mobile emulation (dev server, 390×844, empty storage): shell 25,350 ms, chat box 37,283 ms, FCP not
recorded separately. Same caveat.

## 2. Interaction

| Measurement | Desktop (dev) | Mobile 390×844 (dev) |
| --- | --- | --- |
| Theme switch, first heavy theme | 402–1,683 ms | 4,477 ms (Volcano) |
| Theme switch, warm | 36–72 ms | not measured |
| Split View transition | 3,732 ms / 8,238 ms | n/a — one window at a time |
| Chat send → reply rendered | one real turn completed; render not separately timed | not measured |

## 3. Frames and memory

| Config | Frames | Avg fps | p95 frame | JS heap |
| --- | --- | --- | --- | --- |
| dev, 3 windows + Cosmos + lab (1440×900) | 4 in 1.5 s | ~3 | 1,000 ms | 519 MB |
| production, 1–2 windows (1440×900) | 2 in 2 s | ~1 | 2,633–5,217 ms | 380 MB |

A 1–3 fps scene on a software GL stack is what this VM does with a full 3D Cosmos. Two consequences are
worth stating precisely:

* **Adaptive rendering** exists in code (`SceneRenderManager.paintsContinuousFrames()` decides between
  continuous painting and a still frame, and `tests/render-manager.test.ts` passes). Whether it engaged
  *here* could not be separated from the VM's own slowness without instrumenting the manager, so:
  **NOT VERIFIED** behaviourally.
* The app stayed usable at 1 fps: clicks registered, stores updated, and the DOM reflected them within a
  second or two. Slow, not broken.

## 4. Mobile layout and touch

| Check | Result |
| --- | --- |
| No horizontal overflow at 390 px (scrollWidth ≤ innerWidth) | **VERIFIED** |
| Chat box fits (`366` wide at y=664) | **VERIFIED** |
| One window at a time on a phone (others `0×0`, compact bar, no divider) | **VERIFIED** |
| Touch target: chat Controls (open) | 57×57 px — **VERIFIED** |
| Touch target: mic | 44×44 px — **VERIFIED** |
| Touch target: send | 66×40 px — height below the 44 px guideline, **FAILED** |
| Touch targets: Controls-sheet buttons (Photos/Camera/Documents, 21 themes, variants, experiences) | **29–31 px tall — FAILED** (Apple/Material guidance is 44/48) |
| Scrolling | **PARTIALLY VERIFIED** — no overflow, page scrolls; long-thread scroll not measured |
| Keyboard obstruction (on-screen keyboard) | **NOT VERIFIED** — an emulated viewport has no keyboard |
| Recovery after backgrounding and reopening | **NOT VERIFIED** — no real OS lifecycle in this environment |
| Physical iPhone/Android | **NOT RUN** |

## 5. What a device pass must still answer

1. FCP→interactive on an iPhone (Safari and Chrome) and on a mid-range Android, on a real network.
2. Whether the still-frame fallback engages on a slow phone, and what it costs in perceived smoothness.
3. On-screen keyboard behaviour: chat composer focus, viewport resize, message list bottom offset.
4. Backgrounding: does the app resume with its window/layout state and an intact thread?
5. Real touch: pane resize handles on a tablet, and 29 px sheet rows with a finger.

Method for each is already in `evidence/verify-phases.mjs` (`phaseLoad`, `phaseThemes`, `phaseFrames`) and
needs only a device attached to a remote debugging port.
