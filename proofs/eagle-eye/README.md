# Eagle Eye Core — evidence

Branch: `freebuff/eagle-eye-core` (from `mission/genesis-crash`)

The `/` Genesis v1 Earth Core is the Eagle Eye Core. The core body, orbital rings, emission, memory veins and OrbitControls camera are the existing ones. Eagle Eye adds five architecture layers around it inside the same canvas plus a DOM inspection layer.

## Build stamp of this proof set
Every shot below was taken from a clean tracked tree at code commit `88304025` with a freshly restarted Vite dev server (build log: `[build] LÉLU 8830402 on freebuff/eagle-eye-core (development) at 2026-12-22T18:05:47.343Z`). The footer stamp in every shot reads:

`LÉLU 8830402 · freebuff/eagle-eye-core · development · built 2026-12-22 18:05Z`

No `+dirty`. This commit after it adds only these PNGs and this README; the code on HEAD is identical to `88304025`.

## Files
- `eagle-core-390x844-1-nodes.png` — core with 3D architecture nodes/rings/pathways and activity markers
- `eagle-core-390x844-2-layers.png` — Eagle Eye Core panel open (layer chips, counts, node list)
- `eagle-core-390x844-3-inspect.png` — SHAMAN selected with its real facts and subsystem actions
- `eagle-core-390x844-4-diagnostics.png` — Diagnostics & verification node after a real "Run checks" (8 ok · 6 info · 0 warn · 0 error)
- `eagle-core-360x780-1-nodes.png`, `-2-layers.png`, `-3-inspect.png`
- `eagle-core-430x932-1-nodes.png`, `-2-layers.png`, `-3-inspect.png`
- `eagle-core-1024x659-1-nodes.png`, `-2-layers.png`, `-3-inspect.png`
- `eagle-core-1024x659-4-open-agents.png` — real Agents window opened from SHAMAN (914×425); Eagle Eye overlay hidden (0 node buttons)
- `eagle-core-1024x659-2-rotated.png` — after drag + wheel; first node transform moved from `translate3d(276px, 289px, 0px)` to `translate3d(144px, 337px, 0px)`
- `eagle-eye-*-*.png` — earlier activity overlay proofs (older stamp; code unchanged for that overlay)

## Layout proof (live DOM, same runs as the pictures)

| Size | Nodes | Markers | Canvases | Readout y→bottom | Now text client = scroll | Filter count client = scroll | Filter x→right | Panel y→bottom | Composer input top | Panel clear of input | Text overlapping buttons | Stamp x,y w×h, scroll = client |
|---|---:|---:|---:|---|---|---|---|---|---:|---:|---:|---|
| 390×844 | 32 | 10 | 3 | 62→163 | 174×75 = 174×75 | 41×13 = 41×13 (10/10) | 236→378 | 36,173 342×388 → 561 | 675 | 113 px | 0 | 27,831 357×11, 357=357 |
| 360×780 | 32 | 10 | 3 | 62→178 | 144×90 = 144×90 | 41×13 = 41×13 (10/10) | 206→348 | 36,188 312×312 → 500 | 611 | 111 px | 0 | 23,767 331×11, 331=331 |
| 430×932 | 12 | 5 | 3 | 62→148 | 227×60 = 227×60 | 29×13 = 29×13 (9/9) | 289→418 | 36,173 382×429 → 602 | 763 | 161 px | 0 | 33,918 391×12, 391=391 |
| 1024×659 | 21 | 7 | 3 | 62→103 | 808×15 = 808×15 | 41×13 = 41×13 (12/12) | 870→1012 | 36,122 360×257 → 379 | 398 | 19 px | 0 | 610,644 408×13, 408=408 |

- "Now text" and "count" `client = scroll` means no clipped width or height; the now line wraps to 3–5 lines on the phone sizes (e.g. 390: 174×75) and is fully readable (no ellipsis, no line clamp). The filter stays top-aligned at y 62.
- Panel top follows the measured readout bottom (`max(122, readoutBottom + 10)`), so a taller now line moves the panel down and never covers the composer.
- "Text overlapping buttons" counts every visible non-button leaf text node (HTML and SVG, world and fixed UI) whose live rectangle intersects a visible button: 0 at all four sizes. World label guards hide:
  - 3D portal labels (`WorldLabelGuard`) in the header strip, composer strip and panel rectangles. Measured on the full desktop before the lean switch: "◈ Governor galaxy" at y 344–410 and "◈ Conversation" at y 334–399 (composer strip starts at 374, input top 398) — both wrappers reported `visibility: hidden`.
  - SVG world labels and VisualInterface HUD text (`WorldSvgLabelShield`) when they overlap a fixed button/band or an open panel.
- Node counts vary with live camera and which nodes project outside the chrome. The model has 33 nodes in 5 layers (Nucleus 4, Cognitive 6, Operational 10, Observation 7, External 6); counts in the open panel: `24 live · 4 idle · 4 unavailable · 1 history` (varies with runtime).

## Verified behaviours (this run)
- 3 canvases (same as before), no new WebGL context, no new agent.
- SHAMAN detail opens from the panel; "Open agents" opens real `data-lelu-module-window="agents"` (914×425) and the Eagle Eye overlay hides (0 node buttons).
- Diagnostics node "Run checks" shows the real SelfDiagnostics report: OK 8, Info 6, Warn 0, Error 0, 14 findings, 12:53 local check time (390×844).
- Camera drag + wheel changed the first node's projected transform as listed above.
- Node/layer structure and panel content are unchanged from `d201a6ca`.

## Automated checks
- `npx tsc -b --force` → exit 0 (after every code commit: `044c29ba`, `ef2f83c0`, `f554f89b`, `88304025`)
- `npx tsx --tsconfig tsconfig.test.json --test tests/eagle-eye-architecture.test.ts tests/self-awareness.test.ts` → 14 pass, 0 fail

## Performance (cloud VM, Intel UHD via ANGLE, dev build)
Desktop 1024×659:
- Before (previous pass): 136 draw calls, 111,634 triangles, 1 fps.
- Initial full scene before the measurement switch: 134–189 calls, 112,562–125,702 tris, 1 fps.
- After the manager measures slow: profile `balanced` → `light`, `phoneBudgetActive()` reuses the low-scene branches, DPR 0.6 (buffer 614×395), **52–56 draw calls, 17,656–18,784 triangles, fps 4–13 across samples; final proof sample 10 fps**. A capable desktop never leaves `full` and keeps the full scene.

Phone (narrow, DPR 1, buffer = CSS viewport, profile `balanced`, low-scene branches unchanged):
- 390×844: 36 calls, 15,064 triangles, **fps 7–17** (final sample 7), 3 canvases.
- 360×780: 37 calls, 15,592 triangles, **fps 6–12** (final sample 8), 3 canvases.
- 430×932: 37 calls, 15,288 triangles, **fps 5–10** (final sample 6), 3 canvases.
- All phone samples stay under the 20k triangle budget. JS heap was not isolated this pass; the earlier 541 MB reading came from the dev build plus browser tooling, so the ~120 MB phone heap budget is still not proven by an isolated measurement.
- Eagle Eye's own addition is unchanged: 1,224 triangles / 8 draw calls.

## Known limits
- The VM's GPU/ANGLE is the bottleneck; the lean desktop reaches 4–13 fps, not 60. On capable hardware the profile stays `full`.
- A measured-slow desktop composes fewer leaves and skips portals/deep cosmos — the intended trade for frame rate.
