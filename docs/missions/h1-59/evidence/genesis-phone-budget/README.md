# Genesis phone budget evidence

Branch: `mission/genesis-crash` · commit before this evidence: `34b89303`

Proof runs used Chromium mobile emulation with iPhone UA at the requested viewport and DPR 3. Heap values are measured after forced GC.

## Pictures

- [Genesis 390×844 DPR 3](genesis-390x844-dpr3.png)
- [Genesis 360×780 DPR 3](genesis-360x780-dpr3.png)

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

At 1024×659 desktop with normal renderer, `phoneBudgetActive()` is `false`, `genesisv2` renders 196 draw calls / 462,561 triangles (phone: 16 / 4,038), and Genesis v1 renders 147 draw calls / 213,352 triangles including the heavy deep-cosmos Group; only narrow, low-memory or software-renderer devices get the reduced scene.
