# Genesis phone budget evidence

Branch: `mission/genesis-crash` · commit before this evidence: `34b89303`

Proof runs used Chromium mobile emulation with iPhone UA at the requested viewport and DPR 3. Heap values are measured after forced GC.

## Pictures

- [Genesis 390×844 DPR 3](genesis-390x844-dpr3.png)
- [Genesis 360×780 DPR 3](genesis-360x780-dpr3.png)
- [Genesis 430×932 DPR 3](genesis-430x932-dpr3.png)
- [Desktop Earth 1024×659](earth-desktop-1024x659.png)

## Phone layout checks

The old 360×780 picture was broken by the proof capture, not by an app breakpoint: the capture script forced `#root > div { width: 360px; height: 780px; position: absolute; }`. In this view the app has no 360 px or 780 px layout rule (the nearby `max-height: 760px` rule does not apply at 780 px). A clean 360×780 capture shows the header, Earth framing, mic bar, composer and companion in place.

Header overlap fix: the ambient captions in `VisualInterface.tsx` (`.lelu-vi-eyebrow` and `.lelu-vi-caption`) are hidden below 720 px, so no ambient text sits behind the compass button, Command Palette pill, composer or companion. Desktop keeps the captions.

| Size | Header height | Composer position (x, y, width, height; bottom) |
|---|---:|---|
| 360×780 | 44 px (top 8 → bottom 52) | x 12, y 600, 336×56; bottom 656 |
| 390×844 | 44 px (top 8 → bottom 52) | x 12, y 664, 366×56; bottom 720 |
| 430×932 | 44 px (top 8 → bottom 52) | x 12, y 752, 406×56; bottom 808 |

All three clean pictures show 0 visible `HEARTBEAT`/`TOOLS` ambient text nodes behind buttons.

Caption fix: `CosmosPhaseHUD` (the `ATMOSPHERE` / phase name readout) is now hidden below 720 px. In the refreshed 360×780 and 390×844 pictures, no `ATMOSPHERE`/`Storm` text sits under the mic bar: `.lelu-phase-hud` has `display: none`, and 0 visible text nodes intersect the composer box. Composer positions stay x 12, y 600, 336×56 (360×780) and x 12, y 664, 366×56 (390×844).

## Earth texture check (phone vs desktop)

- Desktop at 1024×659 shows the same pink/white patches on the planet as the phone at the same camera, so the phone texture reduction did not break the map.
- Procedural earth surface pixels at 512 and 1024 have 0 pink pixels and use the same land/ocean colours; the patch pattern comes from the shared scene look, not from the 512 map.
- Texture size: phone 512×512, desktop 1024×1024. Before and after this check: unchanged (no texture change needed).

## Before and after

| Measure | Before 390×844 | After 390×844 | Before 360×780 | After 360×780 |
|---|---:|---:|---:|---:|
| JS heap | ~344–412 MiB | ~117–124 MiB | ~251 MiB | ~110 MiB |
| Triangles | 205,798 | 19.5k–22k | 196,132 | 16,780 |
| Draw calls | 151 | 51–58 | 110 | 38 |
| WebGL contexts | 6 (4 probes) | 2 (0 lost) | 6 (4 probes) | 2 (0 lost) |
| Textures | 12 created / 0 deleted | 12 created / 2 deleted on load | — | 10 created / 1 deleted on load |
| FPS | 1–2 | 4 | 1–2 | 2 |

Measured DPR after adaptive quality was 0.75 (limit ≤1.5). Phone budget is met: heap ≤200 MiB, triangles ≤100,000, draw calls ≤80.

## Three-minute run

- 390×844 DPR 3, 217 s total, two scene switches (`genesis` → `genesisv2` → `genesis`).
- 0 page errors, 0 context losses.
- End state in Genesis v1: 51 draw calls, 19,524 triangles, 123.8 MiB heap, 4 textures.
- Scene switch target on phone: `genesisv2` 16 draw calls / 4,038 triangles.

## Texture disposal after three scene switches

- Created 39, deleted 18, alive 21.
- Alive 21 = **16 renderer-internal textures** (third-party `THREE.WebGLState` creates 4 helper textures per WebGLRenderer; 4 contexts = 16) + **4 active scene material textures** + **1 active companion look texture** in `LeluRigRenderer`.
- No texture from an unmounted scene stays alive. Old scene textures are disposed on unmount; the remaining textures belong to the renderer's own state and the active scene/companion. Renderer-internal textures are left in place.
- Instrumented trace of the surviving textures: 12 internal, 4 active scene, 1 companion on a 3-context run; all old-scene material textures were deleted.

## Desktop check

At 1024×659 desktop with normal renderer, `phoneBudgetActive()` is `false`, `genesisv2` renders 196 draw calls / 462,561 triangles (phone: 16 / 4,038), and Genesis v1 renders 147 draw calls / 213,352 triangles including the heavy deep-cosmos Group; only narrow, low-memory or software-renderer devices get the reduced scene. Phone budget numbers are unchanged by the layout fix.
