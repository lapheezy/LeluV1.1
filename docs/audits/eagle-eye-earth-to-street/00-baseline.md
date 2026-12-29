# Eagle Eye Earth-to-Street — baseline (piece 2)

Recorded 2026-12-22 before any piece-2 code change. This is the "before" every later claim refers to.

## Working branch and HEAD

| Item | Value |
|---|---|
| Working branch | `freebuff/eagle-eye-core` |
| Starting HEAD (piece 2 start) | `7f3a9222` (short) — full SHA from the piece-1 log: see `git log` in the range below |
| `git status --porcelain=v1` at piece 2 start | empty (clean tracked tree; only untracked temp files during work) |
| Remote | `origin` = `https://github.com/lapheezy/LeluV1.1.git` |
| Baseline branch parent | `mission/genesis-crash` (piece-1 notes) |

Piece-2 layout-fix commits on top of `7f3a9222` (all pushed, ordinary push):

| Commit | What |
|---|---|
| `0c72a1ed` | Screen-safe Earth placement (`earthSafeRect`/`placeEarthDisc`/`clampDiscIntoRect`/`earthApproachDir`) and zoom flight; shared disc helpers |
| `40770b8b` | Ambient waypoint timer yields while the cinematic camera owner holds the camera |
| `40de5cf2` | Secondary Earth keeps a steady scale (`lifeScale = 1.05`) across lifecycle phases |
| `31736b70` | Fit-to-band push-away only after the camera flight lands |
| `fdc1ccc7` | Safe placement measured from the globe's current world position every frame (bounded push-away and lateral shift) |
| `9291c570` | Zoom flight aims at the globe's resting slot so the core nebula never hazes the zoomed globe |
| `68555740` | Re-shot Earth proof pictures and README numbers at the clean stamp `9291c57` |

Earlier piece-1 commits (unchanged): `b4e49579`, `ee834c26`, `a7188471`, `0f4094f5`, `7f3a9222`.

## H1.23 — confirmed resolution and integrity

| Item | Value |
|---|---|
| Commit | `b9c550082946739d8088e4bace224bdc994fbfe1` |
| Date / subject | 2026-12-06 15:21:20 +0000 — "H1.23: keep the send engine mounted when the Cosmos is minimised, and never clear a message no one received" |
| Follow-up commit | `2b2025441c16509325be5387ae4fe668ba5f51df` (2026-12-06 15:21:32 +0000) — "H1.23: say exactly which commit the report describes" |
| Object present in this clone | yes (`git cat-file -t` → `commit`) |
| Ancestor of this branch's HEAD | **no** (`git merge-base --is-ancestor b9c55008 HEAD` → false) |
| Where it lives | contained in 15 remote branches, including `origin/mission/h1-23-chat-reliability` (tip `fb5181bfd8af6b44e93f4325ac8bb7a5355c72f4`, 2026-12-08), `origin/b2-best-round5`, `origin/h1-21g-lelu-c2`, `origin/mission/h1-20-operational-autonomy`, `origin/mission/neo-new-session` and the other `origin/freebuff/*` / `origin/mission/*` branches listed by `git branch -r --contains b9c55008` |
| Scope | 63 files, +13043/−24: `src/app/scene/genesis/GenesisChat.tsx`, `GenesisInterface.tsx`, `chat/universe/ChatUniverse.tsx`, `chat/universe/UniverseChatWindow.tsx`, `home/CoreChat.tsx`, `tests/chat-surface.test.ts`, `docs/missions/h1-23/**` (acceptance + evidence), `docs/missions/h1-21/evidence/h23c1/**`, `leluverse/self/journal/2026-12-06-h1-23.md` |
| Touched by this branch | **no** — `git log 31736b70..HEAD` and the whole piece-1/2 range touch none of those source files |

Nothing was reset, reverted, overwritten or discarded. H1.23 is not rebuilt here; it stays where it is on its own branches.

## What CORE and Eagle Eye do today (the "before")

### The `/` Genesis v1 CORE scene

- One WebGL canvas (React Three Fiber) inside `GenesisRenderer.tsx`; the transforming LÉLU Core (`GenesisCore` body from `materials/GenesisCoreMaterial.ts` + `LifeEvolutionVisualizer` on the full scene only) is the main object, with its existing orbital rings, emission, atmosphere, memory veins and Eagle Eye architecture layers (`EagleEyeArchitecture3D.tsx`, DOM overlay `EagleEyeOverlay.tsx`).
- Camera: `OrbitControls` + `GenesisCameraController.tsx` (core-following drift), `cameraFlight.ts` (`cosmos-navigate` / `planet-navigate` flights), `cameraOwnership.ts` (owner = user / cinematic / autonomous), `cameraPoseMemory.ts`, `cameraAuthority.ts`. `ExplorationController.ts` fires an ambient waypoint every 8–18 s unless the owner is `cinematic` or the user is dragging.
- Eagle Eye readout: `[data-testid="eagle-eye-readout"]` at top-left (live counts from `activity.ts`), a filter pill, and the Eagle Eye Core panel (node list, statuses, Earth/Core camera buttons).
- Layout on phones (390×844, 360×780, 430×932) and desktop (1024×659) is asserted by DOM rects: readout, `[data-workspace-pill]` ("Your workspace ↓" pill), composer `textarea`, caption `[data-testid="eagle-eye-earth-status"]`.

### Eagle Eye Earth (secondary globe)

- `render/DebugPlanet.tsx` `TestPlanet` is secondary (`center` from `eagleEye/earthPlacement.ts` `earthLocalCenter(aspect)`, `scale 0.2` → world radius ~0.42 against core 0.9, steady `lifeScale 1.05`). It keeps surface, clouds, city lights, atmosphere; skips the heavy descend LOD layers.
- `eagleEye/EagleEyeEarth3D.tsx` draws in the same canvas: real `activity.ts` items clustered as ring + octahedron markers with geodesic links (more/larger markers as zoom grows), plus 8 planes and 6 ships on curated real air/sea routes with heading and trail, time-compressed (air ×800, sea ×1400–4000 range; see file). Source label in DOM: "not live · positions interpolated". No network, no key.
- Earth placement: a per-frame screen-safe constraint in `TestPlanet` keeps the earth disc inside the free band (below readout/caption, above the pill and composer, 14 px viewport margins). In world view `placeEarthDisc` puts it beside/below-right of the core or on an arc around it. Zoomed, the disc is centred in the band and pushed away along the camera ray if it is larger than the band.
- Camera zoom: the globe click or the panel's `◉ Earth` button dispatches `eagle-eye-fly-earth` → `flyToEarth` aims at the globe's resting slot along `earthApproachDir(aspect)` (portrait `[0.7,0.4,0.58]`, wide `[-0.25,0.31,0.91]`, normalised) at `dist = worldRadius × (wide ? 5.9 : 4.6)`, claims the cinematic camera, and dispatches `cosmos-navigate`. `◎ Core` returns to `[0,0,5]` looking at `[0,0,0]`.
- Published state: `window.__leluEarthView` (`zoomT, altitude, markerCount, planeCount, shipCount, earthRadiusPx, earthX, earthY, coreX, coreY, coreRadiusPx, activityCount, source, freshness, timeLabel, camera`), `window.__leluEarthTraffic`, `window.__leluRenderStats`; overlay root `data-earth-*` attributes; caption `eagle-eye-earth-status`.
- Verified at clean stamp `9291c57` (see `proofs/eagle-eye/README.md`): 390×844 world Earth (286,443) r63 disc [223,380,349,506] clears pill [130,567,…] and composer [66,675,…]; zoom globe centred (195,387) r169 disc [26,218,364,556] sits 8 px below the caption and 8 px above the pill; same camera across frames at every size.

### What does NOT exist yet (scope of pieces 3–6)

- No globe surface/highway data layers, no zoom ladder below "Earth as a globe" (no continents → countries → states → cities → neighbourhoods → streets → cameras), no level-of-detail labels.
- No camera registry, no provider adapters, no spatial index, no bbox/viewport queries, no clustering by geography, no camera markers or selection panel, no live stream/snapshot viewer, no status model (live/stale/offline/unknown), no street-level imagery, no terrain/satellite/street basemap switching, no geocoding in the `/` scene.
- LÉLU's `earth.*` tools (see `03-integration-design.md`) target a separate `EarthCore` singleton/surface (`src/core/earth/EarthCore.ts`, `GenesisEarthCore.tsx`, `GenesisEarthMap.tsx`), not the `/` CORE scene; `executeEarthTool` has no call site in `src/`.
- No external network calls from the Eagle Eye Earth layer; nothing is cached in the repo for cameras.
