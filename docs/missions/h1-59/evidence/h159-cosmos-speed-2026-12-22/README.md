# H1-59 pendant + vest in the Cosmos, and desktop 1024x659 speed

Branch `freebuff/3152c9e69b75a305609bd265`, base `5b97807d`, built 2026-12-22.
All pictures and numbers are from the production build served on `:4173`
(`npx vite build`, `PORT=4173 bun run server.ts`), Chromium with SwiftShader
(`--use-gl=angle --use-angle=swiftshader --enable-precise-memory-info`).

Commits:
- `8d08b5a0` Record the before state for pendant/vest in the Cosmos and desktop speed
- `a067d4f2` Put the real H1-59 P222 pendant and D103 vest in the Cosmos, on phone too
- (this folder's README and the speed fix) — see `git log`

## JOB 1 — real P222 pendant and D103 vest in the Cosmos

### Before (`5b97807d`, files `before.json`, `before-*.png`)
In LÉLU's chat, on both 390x844 and 1024x659:
- "put the P222 pendant into the cosmos" -> `Not done ... ✗ spawn (cosmos.object.spawn)
  Nothing spawned: no artifact matches “P222 pendant”. Build one first, or name an
  existing artifact.`
- "put the D103 vest into the cosmos" -> the same refusal.
- `lelu*.cosmos.objects.v1`: 0 objects. `__cosmosObjectsProbe`: `null` (the object
  layer was not mounted: `GenesisController` skipped `CosmosLayer` whenever
  `phoneBudgetActive()` was true, and `CosmosLayer` skipped `CosmosObjectsLayer`).

Pictures: `before-after-pendant-390x844.png`, `before-after-vest-390x844.png`,
`before-cosmos-390x844.png`, `before-home-390x844.png` and the same four for `1024x659`.

### What changed (`a067d4f2`)
- `scripts/cosmos/build-h159-assets.mjs` -> `public/cosmos/h159/*.stl` + `manifest.json`
  Built from the real H1-59 files:
  - pendant: `docs/missions/h1-59/evidence/step8p222-pendant-apex-smooth/part-{frame,black-inset,emblem,bail,module,back-plate,jumper-ring,chain-01}.stl`
    (354,430 source triangles). One shared bounding box keeps the parts aligned.
  - vest: `docs/missions/h1-59/evidence/step8d103-vest-look-on-d94/vest-gel-d103.stl`
    (5,700 triangles).
  - Vertex-clustering decimation makes two levels of detail from the real triangles.
  - P222's own apex fault (`job-p222-report.json`: pass false, 47.99° vs 8° limit) is
    unchanged; this places the real files, not an approved manufacture.
- `src/core/cosmos/objects/CosmosH159Assets.ts`: asset definitions and `assetScene()`.
  Materials: frame/bail/jumper/chain copper `#b87333` metal 0.95; black inset `#0b0b10`;
  emblem cyan `#22d3ee` with emissive; vest lime gel `#6FA82A`.
- `cosmos.object.spawn` (`CosmosObjectTools.ts`) resolves "P222 pendant" / "D103 vest"
  when no Studio artifact matches, and spawns an ordinary Cosmos object whose parts
  carry the real STL URLs and triangle counts. The existing chat path compiles
  "put the P222 pendant into the cosmos" to this tool (0 model calls).
- `CosmosObjectsLayer.tsx` draws `shape: "asset"` parts with three's `STLLoader`.
  Under the phone budget only asset parts mount, from their low-detail files.
- `GenesisController.tsx` + `CosmosLayer.tsx`: the Cosmos is always mounted; under the
  phone budget it is a lean Cosmos with the objects layer (plus a dark space shell)
  and no deep decor. Primitive-heavy built objects stay off the phone budget.
- `GenesisScene.tsx`: on a software rasteriser the canvas paints **on demand** when real
  asset objects are in the Cosmos (no continuous frame loop), so the objects are
  visible on this VM too.

### After: numbers (files `after.json`, both sizes)

| | 390x844 (phone) | 1024x659 (desktop) |
|---|---|---|
| objects in Cosmos before / after | 0 -> 2 | 0 -> 2 |
| names | H1-59 P222 pendant, H1-59 D103 vest | same |
| parts / meshes | 8 + 1 = 9 | 9 |
| triangles per object (desktop LOD) | 10,198 + 5,700 = 15,898 | same |
| triangles per object (phone LOD) | 2,442 + 778 = 3,220 | same |
| triangles loaded in this VM | 3,220 (low LOD, see note) | 3,220 (low LOD, see note) |
| STL HTTP requests | 9/9 -> 200 (`.low.stl`) | 9/9 -> 200 (`.low.stl`) |
| probe: mounted / missing | `[obj_1, obj_2]` / `[]` | same |
| probe: on screen / in frustum | both true | both true |
| WebGL contexts / lost | 2 / 0 | 2 / 0 |

Note: `phoneBudgetActive()` is true when the GL renderer string is software
(SwiftShader) as well as on a narrow screen, so on this VM the desktop also takes
the low-detail files. On a real GPU at 1024x659 it mounts the high-detail files
(15,898 triangles).

The UI actions that placed them, typed in LÉLU's own composer:
1. `put the P222 pendant into the cosmos` -> `Done locally on the Cosmos scene — no model involved ... ✓ spawn (cosmos.object.spawn) In the Cosmos: obj_1 “H1-59 P222 pendant” · 8 parts · at [-0.62, 0.4, 2.1] · scale 1.55 · moving spin — loaded from the real H1-59 files ...`
2. `put the D103 vest into the cosmos` -> `... obj_2 “H1-59 D103 vest” · 1 parts · at [0.58, -0.12, 2.1] · scale 1.28 ...`
3. `/cosmos turn P222 pendant 55` and `/cosmos turn D103 vest 55` (second angle)
4. `/cosmos frame P222 pendant` and `/cosmos frame D103 vest` (close pictures)

### Pictures
Both objects in the Cosmos:
- `after-cosmos-all-390x844.png`, `after-cosmos-all-1024x659.png`
Second angle:
- `after-cosmos-angle2-390x844.png`, `after-cosmos-angle2-1024x659.png`
Close pictures:
- `after-cosmos-close-pendant-390x844.png`, `after-cosmos-close-vest-390x844.png`
- `after-cosmos-close-pendant-1024x659.png`, `after-cosmos-close-vest-1024x659.png`
Other after shots: `after-before-spawn-*`, `after-pendant-only-*`, `after-vest-added-*`.

Known limit: on the 390x844 phone the chat message panel sits over the lower middle of
the screen, so the all-view shows the upper part of each object above the panel; the
close pictures show the pendant and the vest themselves (partly behind the panel).
The objects are in front of the Earth/core and readable in both.

## JOB 2 — desktop 1024x659 speed

### Finding from the profile (`cpu-before.json`, `compositor-before.json`, `profile-before.json`)
- CPU profile at home: 4,638 of 5,340 ms idle. JS is not the cost.
- Compositor probe at 1024x659: baseline **6.4 rAF fps**. Disabling backdrop-filter
  alone -> 24 fps; disabling the remaining CSS filters/shadows as well -> 60 fps.
  - 9 elements kept `backdrop-filter: blur(...)` even though
    `<html data-lelu-weight="light">` was set: `performance.css` was imported only by
    `GenesisInterface.tsx` (not loaded on the `CosmosHome` view), and in the built CSS
    the minifier had kept only `-webkit-backdrop-filter: none` in the light rule,
    which does not override an inline `backdrop-filter` in Chromium.
- The DOM sky (`CosmosSkyBackdrop`) rewrote a full-screen gradient every 80 ms and
  redrew the 480x270 static canvas, forcing a full-window software repaint.
- Same-step profile (`profile.mjs`): home 46.5 MB heap, 6.0 rAF fps, 2 contexts
  created, 0 lost, 3 canvases, 980 ms long tasks (worst 402 ms); 10 scene switches
  end at 47.8 MB heap, 3 contexts, 0 lost.
- The 331 MB heap / 9 contexts from the earlier broad full-app run was **not**
  reproduced by this profile: the measured baseline here is 46.5 MB and 2->3 contexts.
  No heap leak was observed in this flow.

### What changed
- `src/main.tsx` imports `app/scene/genesis/performance.css` globally, so the light
  profile applies on every view (home included).
- `performance.css`: the standard `backdrop-filter: none !important` sits in its own
  `:where(*)` rule (different selector, so the minifier cannot merge it away with the
  `-webkit-` one), and `filter: none !important` drops the remaining software blur.
- `CosmosSkyBackdrop.tsx` + `SceneRenderManager.ts`: `skyPaintCadence(profile, software)`
  is 1000 ms on a software renderer (1 fps instead of 12.5), the gradient is only
  written when its text changed, and near-invisible static snow (< 0.15) is not
  uploaded on every frame.
- `tests/performance-light-mode.test.ts` checks the unprefixed light rule, the global
  import and the cadence function (2 tests).

### Before / after (same `profile.mjs` steps, 1024x659, `profile-before.json` / `profile-after.json`)

| step | before heap | after heap | before rAF fps | after rAF fps | contexts before -> after |
|---|---|---|---|---|---|
| home | 46.5 MB | 43.4 MB | 6.0 | 60.5 | 2 -> 2 |
| env Cosmos | 40.8 MB | 41.7 MB | 4.0 | 60.5 | 2 -> 2 |
| env Chat Universe | 41.9 MB | 40.6 MB | 4.0 | 61.0 | 2 -> 2 |
| env Work | 40.2 MB | 40.7 MB | 3.0 | 61.0 | 2 -> 2 |
| env Genesis Scene | 40.9 MB | 45.0 MB | 60.5 | 61.0 | 3 -> 3 |
| env Chat workspace | 45.7 MB | 45.3 MB | 61.0 | 61.0 | 3 -> 3 |
| 10 switches soak | 47.4 MB | 47.8 MB | 61.0 | 61.0 | 3 -> 3 (0 lost) |

Other measures:
- Compositor probe baseline: **6.4 -> 35.2 rAF fps** (backdrop filters 9 -> 0,
  animated elements 41 -> 5, CSS filters on elements 4 -> 0). The before probe was
  run before it wrote JSON files, so only its printed values exist (in the
  `8d08b5a0` message notes and this table); `compositor-after.json` is saved. An
  intermediate after run with backdrop off but CSS filters still on measured 22.4 fps.
- Long tasks over the profile run: 2,873 ms total / 689 ms worst before -> 1,086 ms
  total / 427 ms worst after.
- Heap: 46.5 -> 43.4 MB at home; 47.4 -> 47.8 MB after the soak. This is far below
  the earlier 331 MB report, but that 331 MB was not reproducible with these steps.
- WebGL contexts: created 2 on home, 3 after Genesis Scene, 0 lost; flat across 10
  switches in both runs. Canvases stay 3 at home and 2 in the environment view.
- Phone budget and the slow-desktop lean scene: unchanged — `phoneBudgetActive()`
  gates stay as before; the only visual change is flatter (no blur/filter) light mode.

Pictures: `before-profile-home.png`, `before-profile-env-cosmos.png`,
`before-profile-soak-10-switches.png`; `after-profile-home.png`,
`after-profile-env-cosmos.png`, `after-profile-soak-10-switches.png` and the other
`after-profile-*.png` steps.

## Checks
- `npx tsc -b --force`: exit 0.
- New tests: `tests/cosmos-h159-assets.test.ts` (5) and
  `tests/performance-light-mode.test.ts` (2): 7/7 pass.
- Full `npm test`: see the final report for the count with the known 17 failures.
- Voice, backup, Eagle Eye and `main` were not changed.
