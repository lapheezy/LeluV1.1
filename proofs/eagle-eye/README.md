# Eagle Eye Core — evidence

Branch: `freebuff/eagle-eye-core` (from `mission/genesis-crash`)

The `/` Genesis v1 Earth Core is the Eagle Eye Core. The core body, orbital rings, emission, memory veins and OrbitControls camera are the existing ones. Eagle Eye adds five architecture layers around it inside the same canvas plus a DOM inspection layer.

## Eagle Eye Earth (secondary) proof set

The transforming LÉLU Core (`GenesisCore` body + `LifeEvolutionVisualizer` on the full scene) is the main object again; the Earth is a small secondary globe beside/behind it (`scale 0.2`, radius ~0.42 vs core 0.9) carrying its own in-canvas 3D Eagle Eye layer (`EagleEyeEarth3D.tsx`).

Code commits proven here: `b4e49579` (core restored, Earth secondary, 3D Earth layer, tests, journal, playbook), `ee834c26` (core DOM markers out from behind an open panel), `a7188471` (wide-screen zoom framing). Every Earth shot was taken from a clean tracked tree at `a7188471` with a freshly restarted Vite dev server (`[build] LÉLU a718847 on freebuff/eagle-eye-core (development) at 2026-12-22T19:39:36.032Z`). Footer stamp in every Earth shot:

`LÉLU a718847 · freebuff/eagle-eye-core · development · built 2026-12-22 19:39Z`

No `+dirty`. This commit after it adds only the `earth-*.png` shots and this README section; the code on HEAD is identical to `a7188471`.

Files: per size `earth-<size>-1-world.png` (core primary, Earth secondary), `-2-zoom.png` (Earth focused, frame A), `-3-move.png` (same camera, 4.8 s later, frame B), plus `earth-1024x659-4-panel.png` (core panel open with the Earth/Core camera buttons).

### World view (core primary, Earth secondary)

| Size | Earth radius px | Core radius px | Earth / core | Earth markers | Planes | Ships | Activity | Calls | Triangles | fps | Profile | Panel clear of composer | Text × buttons | Canvases |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---:|---:|---:|
| 390×844 | 63 | 143 | 0.44 | 7 | 8 | 6 | 9 | 48 | 17,584 | 6 | balanced | 128 px | 0 | 3 |
| 360×780 | 58 | 132 | 0.44 | 6 | 8 | 6 | 10 | 46 | 17,140 | 6 | balanced | 111 px | 0 | 3 |
| 430×932 | 69 | 158 | 0.44 | 6 | 8 | 6 | 9 | 46 | 17,140 | 5 | balanced | 176 px | 0 | 3 |
| 1024×659 | 55 | 132 | 0.42 | 3 | 8 | 6 | 10 | 64 | 20,816 | 8 | balanced (DPR 0.6, buffer 614×395) | 19 px | 0 | 3 |

Panel open (core panel with the new `◉ Earth` / `◎ Core` buttons): panel 390: 36,158 342×388→546 vs input top 675; 360: 36,188 312×312→500 vs 611; 430: 36,158 382×429→587 vs 763; 1024: 36,122 360×257→379 vs 398. `flyBtn` 62×28 inside the panel header at all sizes. While the panel is open the core's DOM world markers are hidden (0 node buttons), so nothing sits behind the panel text. Text × buttons = 0 at every size, panel open and closed. Footer stamp scroll = client (357=357, 331=331, 391=391, 408=408).

### Zoomed Earth (Earth focused, panel closed, caption shown)

| Size | zoomT | Altitude | Earth radius px | Earth markers | Activity | Calls | Triangles | fps | Profile | Caption (x,y w×h) | Text × buttons |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---|---:|
| 390×844 | 0.76 → 0.60 | 5.0 → 7.0 | 157 → 114 | 12 → 14 | 12 → 13 | 44 | 16,908 | 8–9 | light | 12,141 366×39 | 0 |
| 360×780 | 0.80 → 0.80 | 4.6 → 4.6 | 159 → 158 | 11 → 13 | 12 → 14 | 41 | 16,260 | 10 | light | 12,156 336×39 | 0 |
| 430×932 | 0.80 → 0.80 | 4.6 → 4.6 | 190 → 189 | 12 → 14 | 12 → 14 | 45 | 16,920 | 7 | light | 12,141 406×39 | 0 |
| 1024×659 | 0.69 → 0.68 | 5.9 → 6.0 | 122 → 121 | 11 → 13 | 12 → 14 | 52–54 | 19,728 | 7–8 | light (DPR 0.6) | 12,111 437×26 | 0 |

- Caption text: `◉ Eagle Eye Earth · N markers · 8 planes · 6 ships · not live · positions interpolated`; overlay root carries `data-earth-zoom / -markers / -planes / -ships / -px / -core-px / -activity / -source / -freshness`.
- Markers grow and split with zoom: world 3–7 clusters → zoom 11–13 clusters; each cluster is a ring on the globe surface plus an octahedron in space above it, with great-circle links between nearby clusters. Activity count is the real `activity.ts` snapshot (9–13 items, varies with runtime).
- Camera position `[x,y,z]` was identical between frames at every size: 390 `[2.13,0.28,0.81]`, 360 `[-0.09,-0.04,1.35]`, 430 `[0.39,0.20,1.44]`, 1024 `[1.24,1.06,1.81]`. The 390 Earth radius changed between frames (157 → 114 px) because the globe follows the existing life-evolution `planetScale` breathing, not because the camera moved.
- 8 planes and 6 ships in every view; curated real routes between real airports/ports (e.g. JFK–LHR, SIN–SYD, SHA–LAX, RTM–NYC, SAN–CPT); time-compressed ×800 air / ×4000 sea; source and freshness labelled in the caption and the DOM attributes. No network, no paid key.
- On 1024×659 the wide-aspect flight stands further back and aims below the globe centre so the Earth and caption fit between the readout and the composer (Earth bottom ~370 px vs composer input top 398 px).

### Traffic moving between the two frames (4.8 s apart, same camera)

`window.__leluEarthTraffic` projected screen positions and route fractions:

| Size | Plane | Frame A → B (px) | Move | Fraction A → B | Ship | Frame A → B (px) | Move | Fraction A → B |
|---|---|---|---:|---|---|---|---:|---|
| 390×844 | air-jfk-lhr | (293,329) → (278,335) | 16.2 px | 0.212 → 0.409 | sea-rtm-nyc | (294,291) → (260,321) | 45.3 px | 0.137 → 0.173 |
| 360×780 | air-jfk-lhr | (272,264) → (220,254) | 53.0 px | 0.200 → 0.389 | sea-rtm-nyc | (184,253) → (157,253) | 27.0 px | 0.135 → 0.169 |
| 430×932 | air-jfk-lhr | (310,299) → (233,285) | 78.3 px | 0.327 → 0.547 | sea-rtm-nyc | (223,290) → (186,289) | 37.0 px | 0.158 → 0.198 |
| 1024×659 | air-jfk-lhr | (571,156) → (526,150) | 45.4 px | 0.190 → 0.379 | sea-rtm-nyc | (498,149) → (477,149) | 21.0 px | 0.133 → 0.167 |

### Earth checks and limits
- `npx tsc -b --force` → exit 0 (after `b4e49579`, `ee834c26`, `a7188471`).
- `npx tsx --tsconfig tsconfig.test.json --test tests/eagle-eye-earth.test.ts tests/eagle-eye-architecture.test.ts tests/self-awareness.test.ts` → 18 pass, 0 fail.
- Full `npm test` on `a7188471` → 4246 tests, 4196 pass, **17 fail** (the same known pre-existing failures as before this pass: workflow/credential check, wardrobe node checks, GenesisInterface placeholder, path-outside-src sandbox, Universe composer chat, V2 evidence, vest/pendant foundry workflows, two `self-change-awareness` checks broken by older playbooks `cosmos-creative-runtime-integration.json` and `h1-58-round33-shoulder-edge.json` and the older `journal/2026-12-22-genesis-crash.md`, and three streaming-persistence/`skipping` checks), 33 skipped. None is in `eagle-eye-earth`, `eagle-eye-architecture` or `self-awareness`.
- Phone scene stays under the 20k triangle budget in world and zoom views (16.3k–17.6k), 41–52 draw calls, 3 canvases, no new WebGL context.
- Known limits: routes are curated real routes with interpolated time-compressed positions, not a live feed (labelled `not live · positions interpolated`); a plane/ship that reaches its destination restarts at the origin (discontinuous jump seen when a wrap lands inside the 4.8 s window); the Earth's life-evolution scale breathing changes its on-screen radius over time; the cloud VM stays at 5–10 fps and the measured-slow desktop stays at `balanced` with DPR 0.6 and 20.8k peak triangles in this pass; the core's DOM node/marker overlay is hidden while focused on the Earth or while a panel is open, so Eagle Eye on the Earth is purely 3D.

## Eagle Eye Core proof set — build stamp (`88304025`)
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
