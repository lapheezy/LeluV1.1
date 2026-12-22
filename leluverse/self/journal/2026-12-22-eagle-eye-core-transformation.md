---
date: 2026-12-22
title: "Eagle Eye Core — the CORE becomes the spatial architecture"
by: Freebuff
commits: []
playbooks: []
---

Starting point: branch `freebuff/eagle-eye-core` at `08cb0988` (Eagle Eye read-only activity overlay on the OG Earth Core).

Architecture found (before this piece):
- The live `/` route is Genesis v1: `GenesisScene.tsx` (`GenesisV1Workspace`) → one `<Canvas>` → `GenesisController.tsx` → `render/GenesisRenderer.tsx`. The core body is the Earth `TestPlanet` (`render/DebugPlanet.tsx`) at `[0, 1.15, 0]`, radius ~2.1, with `CoreOrbitalRings`, `CoreEmission`, `CoreAtmosphere`, `CoreMemoryVeins`, and the camera is `GenesisCameraController.tsx` (OrbitControls: drag, wheel, touch).
- The transforming plasma core shader (`materials/GenesisCoreMaterial.ts`, `materials/GenesisCore.tsx`, form layers) belongs to the v2 scene (`GenesisV2Scene3D.tsx` via `GenesisLab.tsx`); it is not mounted on `/`. It was left untouched.
- The five layers reuse the real authorities: the V2 generated architecture (`core/neural/multiverse/cognitiveArchitecture.generated.json`, 78 modules, 488 import edges), `ArchitectureMap`, `ExecutiveBoard`, `AgentStore`, `Shaman`, `Sentinel`, `SelfDiagnostics`, `readiness()`, `KvStore`, `ConfigStatus`, `SelfChangeAwareness`/activity store, and the render stats (`window.__leluRenderStats`).
- The flat system map lives in the Neural Map (`NeuralMapView` / `MultiverseView`) and `GenesisSelfDevPanel` Architecture tab. On `/` it is no longer the primary CORE interface: the 3D Eagle Eye Core is.

What was built (all inside the existing world canvas and the existing overlay):
- `eagleEye/architecture.ts`: 33 nodes in 5 layers — Nucleus 4, Cognitive 6, Operational 10 (SHAMAN, Executive Board, Executive Galaxies, Agent Universes, Engineering, Memory Garden, Caretaker, M.S. Ma'at Sentinel, Governor, Agent Forge), Observation 7, External 6. Every node carries a real status (`live`, `idle`, `unavailable`, `history`) and plain facts; measured V2 module numbers (files, lines, imports) attach where a real module exists. No simulated fixtures.
- `eagleEye/EagleEyeArchitecture3D.tsx`: in-canvas geometry around the existing core — 5 thin orbital rings (one per layer, rotating, faster when its layer has live activity), one instanced octahedron mesh for the 33 nodes (pulsing live nodes, grey unavailable, highlighted selection), layer-ring and cross-layer connection line sets, plus highlighted pathways from a selected node. Adds 1,224 triangles and 8 draw calls, no new context/camera/renderer.
- `eagleEye/EagleEyeProbe.tsx`: now also projects all architecture nodes with the same live OrbitControls camera; far-side nodes pin to the core limb.
- `eagleEye/EagleEyeOverlay.tsx`: nodes are DOM buttons around the core; tapping the readout opens the Eagle Eye Core panel with layer on/off chips, a node list and a detail view (status, facts, real "Open <panel>" action, "Inspect module" via Neural Map, Return to core). The Observation "Diagnostics & verification" node runs the real read-only `SelfDiagnostics.run()` and shows its report. Activity markers and the existing filter/list stay. Markers keep clear of the header, composer, mic bar and workspace pill. The overlay hides while a real module window or the Neural Map is open, so it never covers their buttons.
- Flat map: not removed; it remains reachable from the Node detail ("Inspect module") and the existing panels. It is no longer the CORE's primary view.

Real sources wired per layer:
- Nucleus: activity store (chats, tasks, agents), `ExecutiveBoard.snapshot()`, readiness registry.
- Cognitive: measured V2 architecture modules (memory, cognition, reasoning, identity, selfdev, conversation, retrieval).
- Operational: `AgentStore.list()/runnable()`, `ExecutiveBoard.snapshot()`, `Sentinel.getSnapshot()`, `ArchitectureMap`, `KvStore`.
- Observation: readiness registry, `SelfDiagnostics.getLastReport()/run()`, Sentinel, activity store, commits (`SelfChangeAwareness`), render stats, `KvStore`.
- External: `ConfigStatus.configCapabilities()` (8 providers, Supabase project URL + publishable key), env-name presence for GitHub (never values), readiness network/voice, `navigator.mediaDevices`, `speechSynthesis`, `KvStore`.

Runtime verification (browser, dev server on port 3002, Chromium in the cloud VM):
- 390×844: 12 node markers across all 5 layers, 4 activity markers, 3 canvases (2 WebGL + 2D, same as before), counts "21 live · 7 idle · 4 unavailable · 1 history", 33 list rows; readout/filter/panel clear of composer (panel bottom 464 vs input top 675; 0 text overlaps, 0 button hits).
- 360×780: 12 nodes, all layers, 4 markers, 3 canvases; panel bottom 438 vs input top 611; 0 overlaps.
- 430×932: 13 nodes, all layers, 4 markers, 3 canvases; panel bottom 501 vs input top 763; 0 overlaps.
- 1024×659: 28 nodes in the open-panel sample, 7 markers, panel bottom 369 vs composer input top 398; 0 overlaps with fixed UI.
- Layer toggle verified: hide Cognitive → 0 cognitive node buttons (14 total), `aria-pressed=false`.
- Selection verified: SHAMAN shows agents 11, runnable 11, routing 0; measured V2 module 7 files / 2,145 lines / 23 imports. Executive Board shows its six executive statuses. AI providers reads "Unavailable · 0/8 configured" with all 8 missing credential names (real ConfigStatus, not a fixture).
- Diagnostics verified: "Last check ... 8 ok · 6 info · 0 warn · 0 error".
- Subsystem open verified: "Open agents" opened the real `agents` module window (914×425); the Eagle Eye overlay hid while it was open and returned after reload.
- Camera: a desktop drag + wheel changed the projected node transforms (documented shot `eagle-core-1024x659-2-rotated.png`). The interaction automation became unresponsive afterwards, so touch was not automated beyond the same pointer path.
- Automated checks: `npx tsc -b --force` exit 0; `npx tsx --tsconfig tsconfig.test.json --test tests/eagle-eye-architecture.test.ts tests/self-awareness.test.ts` → 14 pass, 0 fail.
- Performance (cloud VM, Intel UHD via ANGLE, dev build): 390×844 `__leluRenderStats` showed 38 draw calls, 15,520 triangles, 18 fps, DPR 1, profile balanced; 1024×659 showed 136 draw calls, 111,634 triangles, 1 fps. Chrome reported 541 MB JS heap at 390 from the dev server + tooling; that is not an isolated app heap, so the ~120 MB phone budget was not proven by this measurement. Eagle Eye's own addition is 1,224 triangles / 8 draw calls.

Known limits:
- Environment had no provider API keys; External shows them unavailable. A server-held credential can exist while the page sees none.
- Touch was not automated; drag + wheel were shown.
- Desktop 3D scene portals ("Travel to ...") drift with the world and can pass under the fixed Core panel.
- Repairs are not started from observation: diagnostics run read-only checks; repairs stay in their authorized panels.
- The flat Neural Map and the V2 plasma-theme scene were not removed or merged; the Earth core remains the visible CORE body on `/`.

Files: `src/app/scene/genesis/eagleEye/architecture.ts`, `EagleEyeArchitecture3D.tsx`, `EagleEyeProbe.tsx`, `EagleEyeOverlay.tsx`, `projection.ts`; `src/app/scene/genesis/render/GenesisRenderer.tsx`; `tests/eagle-eye-architecture.test.ts`; `proofs/eagle-eye/*`; this journal.
