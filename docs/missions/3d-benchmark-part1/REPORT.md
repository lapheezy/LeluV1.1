# LÉLU 3D PRODUCTION PIPELINE — PART 1: AUDIT AND FREE-ENGINE BENCHMARK

Date: 2026-12-14. Author: Codebuff (Buffy), for Heru.
Branch worked on: `freebuff/808fbc2d96daf06beef2d77b`.
No application code was changed. No push.

---

## 1. Verified starting state (before any change)

| Item | Value |
| --- | --- |
| Starting branch named in the brief | `integration/m16-3-wp05-reconciliation` (remote branch exists: `remotes/origin/integration/m16-3-wp05-reconciliation`) |
| Branch this worktree is on | `freebuff/808fbc2d96daf06beef2d77b` |
| Full HEAD SHA | `de94203e6d3f47297d9f37be20cf833d4d1d81c3` |
| Working tree | clean (`git status --porcelain` empty) |
| Remote | `origin https://github.com/lapheezy/LeluV1.1.git` |
| Machine | 4 vCPU, 15 GB RAM, no NVIDIA GPU (`nvidia-smi` not found, no `/dev/dri`), no libGL |

The vest round-3 work in the other chat was not touched: no branch switch, no
reset, no stash.

### Commit prefix 594ea37f

| Item | Value |
| --- | --- |
| Full SHA | `594ea37f131352f56d960eb28e245b76aec741a1` |
| Subject | `H1.58 phase 11c: the shards, the specks, the waist and the port` |
| Date | 2026-12-13 11:57:20 +0000 |
| Author | Codebuff |
| Branch that contains it | `freebuff/808fbc2d96daf06beef2d77b` (local branches checked one by one; only this one contains it) |
| Where it stands now | It is an **ancestor** of HEAD, 13 commits behind. The later phase-B commits (`6ba615a9` seeded gel web, `b33b175c` grey body form and hardware, `de94203e` B2 renders) replaced the phase-11 geometry it describes. |

`docs/missions/h1-58/PHASE-A-AUDIT.md` says 594ea37f was also on
`freebuff/e042030e250fc7a6b244e990` and `integration/m16-3-wp05-reconciliation`.
No local branch `freebuff/e042030e250fc7a6b244e990` exists in this clone, and
`git branch --contains` returns only the chat branch, so that claim cannot be
confirmed here. It is recorded as unconfirmed.

---

## 2. PHASE A — what the pipeline really does

All paths below are relative to `docs/missions/h1-58/` unless stated.

| Stage | Code (file:line) | What it does | Limit |
| --- | --- | --- | --- |
| Geometry engine | `models/lelu_geometry.py:1-476`; writer `:371-474` | Hand-written triangle generator: `loft`, `ring_strip`, `ribbon`, `torus`, `cylinder`, `box`, `tube_along`, grids. Numpy only. | No CAD kernel, no boolean solids, no subdivision, no cloth or body scan. |
| Procedural modelling | `models/build_vest.py:676` (`build`), panel builder `:188`, `models/build_pendant.py:349` | The vest is an ellipse solved to a 980 mm perimeter (`build_vest.py:68-76`) swept in height, with a seeded opening layout (`models/vest_web.py:62` `layout`, `:117` `coverage`) and a dripped hem (`vest_web.py:145` `drips`). The pendant is a two-circle teardrop loft (`lelu_geometry.py:59` `teardrop_loop`). | Every dimension is a typed constant marked `proposed`/`estimated`; nothing is traced from a picture. |
| Reference-image processing | **none in the builders**. `models/fidelity.py:44` and `:158` open an image, but only in the comparison harness | No builder opens a reference file. Numbers carry comments naming an H1.38 row (`build_vest.py:30-70`, `build_pendant.py:30-60`); a human read the row. | A picture cannot change the model. `fidelity.py:31-36` refuses to score while `reference/MANIFEST.json` says `received: 0`. |
| Geometry reconstruction / refinement | none | Refinement is commit-by-commit hand editing of the builders (e.g. `6ba615a9`, `de94203e`). | There is no reconstruction step to name. |
| Material and texture generation | `models/lelu_render.py:23-101` (`MATERIALS`) | Flat PBR factors: albedo, metalness, roughness, emission, alpha, IOR. 16 extra `emblem_*_halo` materials fake a glow. | No texture map, no normal map, no subsurface, no transmission, no anisotropy, no measured BRDF. |
| Mesh optimisation | none | Triangles are emitted directly at the target count. | No decimation, no remesh, no LOD. |
| GLB export / import | `models/lelu_geometry.py:371-474`; `models/export_glb.py:31-33`; `viewer/app.js` (three.js r160 `GLTFLoader`) | glTF 2.0 binary, one mesh + one node per part, world-space positions, `pbrMetallicRoughness`, `KHR_materials_emissive_strength`, `KHR_materials_ior`. | `alphaMode: BLEND` only (`:443-445`); no textures; open surfaces (see below). |
| Viewer and render | `models/lelu_render.py:229` (`rasterise`), `:558` (`render`); `viewer/index.html` + `viewer/app.js`; app viewer `src/app/scene/genesis/chat/Model3DView.tsx:67` | CPU z-buffer rasteriser (shadow map, PCF, screen-space AO, filmic tonemap) and a separate three.js WebGL viewer. | Two renderers, two looks; the CPU one cannot draw glass (`lelu_render.py:39-42`). |
| One real run, measured | this benchmark | `python export_glb.py` in `models/`: **2.09 s wall, 2.13 s user CPU, 0.17 s sys, 267 MB peak RSS, 4 cores, no GPU**. Output: `vest.glb` 11,138,488 B, `pendant.glb` 1,386,380 B (`pendant 35,661 tris, vest 243,050 tris` printed by the builder; the committed GLB holds 140,918 vest triangles after the part split). | Build time is not the problem. Fidelity is. |

### Measured export integrity (trimesh, on the committed GLBs)

| Model | Bytes | Parts | Vertices | Triangles | Watertight | Boundary edges | Material maps |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `h1-58-vest.glb` | 11,138,488 | 147 | 388,780 | 140,918 | **no** | **385,110** | none |
| `h1-58-pendant.glb` | 1,386,380 | 328 | 30,153 | 35,661 | **no** | **18,879** | none |

Boundary edges are edges used by one triangle only: every panel rim, every bead,
every strap is an open surface. The assembly is a list of shells that happen to
sit next to each other, not a closed solid and not a hierarchy.

### Failure points I can prove

1. **No reference in the loop.** No builder reads an image (`models/build_*.py`).
2. **The body is an equation.** Chest depth is `DEPTH_RATIO = 0.5` (`build_vest.py:38`) — no row states depth — and every surface point is that ellipse (`build_vest.py:131-140`).
3. **The gel is a clamped slab.** Thickness is `WEB_T * 0.5 * round_ * (1 + 0.22*flow)` then `np.maximum(thick, 1.55)` (`build_vest.py:232-236`), so the sheet is between about 3.1 mm and 4.3 mm everywhere. It cannot swell at a strand crown or thin to a film at a pour.
4. **Openings are too small, material too much.** The build prints `coverage 0.83` on the front and openings 23–36 mm wide; the reference web is mostly hole with 10–25 mm strands.
5. **Glass cannot survive.** `alpha=0.78` is written as `alphaMode: BLEND` (`lelu_geometry.py:443-445`) and the CPU renderer deliberately draws it opaque (`lelu_render.py:39-42`).
6. **Rim artefacts.** The cut threshold is set twice, `CUT = 0.55` then overwritten `CUT = 0.35` (`build_vest.py:227`, `:252`); the close-up shows spiked teeth and a raised bead around every opening, which is the z-fighting the comments there describe.
7. **The chain is not attached.** Recorded in `PHASE-A-AUDIT.md`: the lowest link sits 18.08 mm above the bail.

---

## 3. Why the old output looks like rigid plastic shells

Five mechanisms, all in code:

1. **The shape is an offset of an analytic ellipse, not a body.**
   `build_vest.py:68-76` solves one ellipse for a 980 mm perimeter and
   `build_vest.py:131-140` (`Surface.point`) evaluates it at a height
   multiplier. Every panel, bead, node and strap is a point on that one
   analytic surface. A constant offset from an ellipse is a barrel. The
   render shows exactly that: a lime barrel over a grey cylinder.
2. **Thickness has no range.** `build_vest.py:232-236` gives a half-thickness of
   1.55–2.15 mm and clamps the minimum at 1.55 mm. A gel pour needs 0.3 mm at a
   film edge and 8–12 mm at a crown. With a 2:1 range the material reads as
   sheet plastic, not as a viscous solid.
3. **The material is a flat factor, and the rasteriser drops the alpha.**
   `lelu_render.py:46-56` sets `gel_neon` to albedo (0.561, 0.831, 0.102),
   roughness 0.10, emissive (0.006, 0.020, 0.001), alpha 0.78 — and the comment
   at `lelu_render.py:37-42` states the rasteriser "keeps it opaque because its
   glass path is tuned for the pendant window". So the vest render is a matte
   opaque surface with a weak emissive term: plastic. In the GLB the same
   material becomes `alphaMode: BLEND` with no transmission, no volume and no
   thickness map (`lelu_geometry.py:443-450`), so a viewer blends it like a
   decal instead of bending light through it.
4. **The openings are small holes in a continuous sheet, not a web.**
   `vest_web.py:20-21` sets `WEB_T = 7.0` and `FEATHER = 2.6`; the layout gives
   openings of 23–36 mm against a 538 × 330 mm panel, so 78–83 % of the panel is
   material. The reference is the opposite: thin strands and big voids.
5. **The surfaces are faceted and un-subdivided.** Normals come from finite
   differences on the grid (`build_vest.py:141-160`), there is no subdivision or
   smoothing pass, and each hole rim is closed with a bead swept on the sampled
   contour. Under a tight specular the result is hard plastic facets and a
   visible lip, not a wet gel fillet.

For the pendant, the same causes plus two more: the outer form is a two-circle
loft (`lelu_geometry.py:59`), so there is no faceted bezel; and the copper is a
flat albedo (0.945, 0.620, 0.510) at metalness 1.0 (`lelu_render.py:24`) with no
grain, so it renders as beige plastic, not planished copper.

---

## 4. PHASE B — candidates, tested

Every row is from a live test in this session, not from a marketing page.

| # | Candidate | Free at point of use? | Registration / payment | Output | Licence | Hardware | Real generation time | Usable by LÉLU now? |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **three.ws Forge** (`three.ws/forge`, `/api/forge`, `/api/mcp-studio`) | The free lanes exist (TRELLIS on NVIDIA L4, Hunyuan3D, TripoSG) but **generation is refused without an account**. | **Required.** `POST /api/forge` → `401 {"error":"sign_in_required"}`. MCP `forge_free` → `status: sign_in_required, retryable: false`, `sign_in_url https://three.ws/api/mcp-studio?auth=oauth`, `api_keys_url https://three.ws/dashboard/api-keys`. No card, no wallet. | GLB source, plus OBJ/STL/PLY/USDZ/FBX/3MF conversions | ToS §5: you keep your content; free tier is 60 generations/hour per account; High quality needs $THREE | Their cloud (NVIDIA L4 / HF Spaces) | none — blocked before submit | **No, not yet.** One free account would unblock it. |
| 2 | **TRELLIS.2** (`microsoft/TRELLIS.2`, `trellis2.dev`) | Code MIT, weights free. Self-host needs an NVIDIA GPU of **≥24 GB** (verified A100/H100). | No account for the repo. HF Space `microsoft/TRELLIS.2` runs on ZeroGPU. | GLB/OBJ | MIT (repo `LICENSE`) | ≥24 GB VRAM, CUDA 12.4, flash-attn | HF Space refused anonymously: `AppError: The requested GPU duration (360s) is larger than the maximum allowed. Subscribe to Hugging Face PRO…` | **No.** No GPU on this machine, and the public Space needs PRO for an anonymous caller. |
| 3 | **Hunyuan3D-2 / 2.1** (`Tencent-Hunyuan/Hunyuan3D-2`) | Code and weights free to download. | No account for the repo. | GLB/OBJ | **Tencent Hunyuan 3D 2.0 Community Licence** — not applicable in the EU, UK and South Korea; commercial use limited by territory and scale | 6 GB VRAM shape only, 16 GB with texture | HF Space `tencent/Hunyuan3D-2.1` refused anonymously: `AppError: The requested GPU duration (270s) is larger than the maximum allowed. Subscribe to Hugging Face PRO…` | **No.** GPU + territory-limited licence. |
| 4 | **TripoSR** (`VAST-AI-Research/TripoSR`) | **Yes, fully.** Proved by running it here. | None. Weights from `stabilityai/TripoSR` download anonymously (1.5 GB in 7 s). | GLB, OBJ, texture atlas or vertex colours | **MIT** (`LICENSE`: "Copyright (c) 2024 Tripo AI & Stability AI") | **CPU is enough** (this run). Needs ~3.8 GB RAM at 128 res, **11.6 GB at 192** | **pendant 22.4 s** (128 res) / **59.0 s** (192 res); **vest 17.7 s** (128) / **44.8 s** (192) | **Yes.** Runs from code, no key, no quota. |
| 5 | **Hi3D** (`hi3d.pro`) | **No — it does not generate at all.** | None, because there is nothing to register for. | The page advertises GLB/OBJ/STL; no file is ever produced. | Terms claim commercial use of outputs. | n/a | Pressing **"Create 3D for Free"** with a real reference uploaded sends `GET https://hi3d.pro/go` → `302 location: https://www.meshy.ai/?via=UegCOgU6`. No upload, no API call, no mesh. | **No.** It is an affiliate funnel to Meshy (paid, account). |
| 6 | **Needle Mesh Baker** (`engine.needle.tools`) | **No at the point of use.** Docs: you can load, bake and compare for free, but **downloading the baked `.glb` requires a licence** (one-time purchase / Needle Engine Pro). | Needle account + paid licence to export | GLB in, GLB out + PNG maps | Commercial product licence | Desktop browser with WebGPU, 6 GB VRAM for its image-to-3D | not run: the export is gated by a paid licence | **No.** It is a baker/optimiser for meshes you already own, not a free generator. |
| 7 | **Hugging Face ZeroGPU Spaces** (any engine) | The GPU is free but **rationed**; anonymous callers get a small shared quota and a 60 s-per-call ceiling. | Not for small jobs; HF PRO for >60 s per call | GLB | follows the engine | their A10G | two engines refused on duration; then `AppError: You have exceeded your ZeroGPU quota (120s requested vs. 171s left). Try again in 23:59:34.` | **No.** Quota exhausted, and the big engines need PRO. |

### What this means for the "no NVIDIA GPU" rule

Remote free GPU compute exists and is real (three.ws L4 lane, HF ZeroGPU A10G).
In this session every remote lane that could run TRELLIS or Hunyuan3D was closed
for one reason only: **an account**. Both are free accounts, neither needs a
card. That is the single blocker. Local CPU generation is therefore not equal
performance: it is TripoSR, a 2024 model at 128–192 resolution, and the results
show it (§5).

---

## 5. PHASE C — real generations on our two products

Source images: `ref/reference-vest-sheet.png` (800 × 1230, cropped from
`docs/missions/h1-58/reference/lelu-vest-sheet.png`) and
`ref/reference-pendant-front.png` (1050 × 2020, cropped from
`lelu-pendant-front.png`). The originals are kept beside them as
`*.original.png`. Note: the brief names `ref/reference-*.png`; this branch has
no `ref/` directory — the two real reference files live under
`docs/missions/h1-58/reference/` and are copied here unchanged apart from the
crop. I checked the two images by eye: `lelu-vest-sheet.png` is the vest sheet
and `lelu-pendant-front.png` is the pendant, so in this branch the names are not
swapped.

No generated concept art was used.

### Result A — LÉLU SLIME VEST

| Engine | Tier | Time | File | Geometry | Verdict from the pictures |
| --- | --- | --- | --- | --- | --- |
| TripoSR (CPU, local) | 128 res, no bg cut | 17.7 s, 3.8 GB | `models/vest-triposr-cpu.glb` | 196k verts / 39k tris, watertight, 3 components | A dark lumpy rock. The whole photo became one solid mass. No web, no openings, no drips. |
| TripoSR (CPU, local) | 192 res, rembg cut | 44.8 s, 11.6 GB | `models/vest-triposr-cpu-r192.glb` | 35,574 verts / 70,984 tris, watertight, **45 components**, unit scale | Still a solid slab, now with the man's silhouette fused in. No holes at all. **Fails the "no rigid shell" test outright.** |
| H1.58 (current) | — | 2.09 s build | `models/h1-58-vest.glb` | 388,780 verts / 140,918 tris, not watertight, 147 named parts | A lime barrel with small teardrop holes, a raised bead on every rim, flat drips, opaque. Wrong scale of holes, no translucency, but at least it is a vest-shaped web with parts. |

Judged criteria: organic web, open channels, variable thickness, smooth
transitions, translucent gel, four views, dock placement, sensors, closures.
H1.58 scores on placement and parts; TripoSR scores on nothing for this product.

### Result B — COPPER EEG PENDANT

| Engine | Tier | Time | File | Geometry | Verdict from the pictures |
| --- | --- | --- | --- | --- | --- |
| TripoSR (CPU, local) | 128 res, no bg cut | 22.4 s, 3.8 GB | `models/pendant-triposr-cpu.glb` | 19,646 verts / 39,284 tris, watertight, 3 components | A black lumpy slab with a small bail. |
| TripoSR (CPU, local) | 192 res, rembg cut | 59.0 s, 11.5 GB | `models/pendant-triposr-cpu-r192.glb` | 18,566 verts / 37,144 tris, watertight, **1 component** | Recognisable: a teardrop body, a bail with a real hole, a chain that threads it. Bezel is a rounded rim, no facets, no black inset, no blue symbol, no side sensor, no microcontroller; colour is photo-baked copper-brown. |
| H1.58 (current) | — | 2.09 s build | `models/h1-58-pendant.glb` | 30,153 verts / 35,661 tris, not watertight, 328 named parts | Correct teardrop outline, bail, threaded chain, black window with a lit emblem; copper renders beige, no bezel facets, no side sensor, module inside the body; chain hangs 18.08 mm above the bail. |

### Score table (1 = fail, 5 = production-ready)

| Criterion | H1.58 vest | TripoSR vest | H1.58 pendant | TripoSR pendant |
| --- | --- | --- | --- | --- |
| Visual similarity to the reference | 2 | 1 | 2 | 2 |
| Geometric accuracy | 2 | 1 | 3 | 2 |
| Surface and topology quality | 2 | 4 | 2 | 4 |
| Material fidelity | 2 | 1 | 2 | 1 |
| Export integrity | 3 | 4 | 3 | 4 |
| Editable component structure | 4 | 1 | 4 | 1 |
| Generation time | 5 | 3 | 5 | 3 |
| Resource use | 5 | 2 | 5 | 2 |
| Free-use restrictions | 5 | 5 | 5 | 5 |
| **Total / 45** | **30** | **22** | **31** | **24** |

Verdict: **no tested engine beats H1.58 on either product.** TripoSR wins only
on closed, watertight geometry and small file size. On the two products that
matter it loses: the vest becomes a slab, the pendant loses its bezel, display
and sensor. TRELLIS.2 and Hunyuan3D — the engines that could plausibly beat
H1.58 — were never allowed to run, because both free remote lanes require a free
account.

### Before / after pictures (all in `shots/`)

- `before-vest-front.png`, `before-vest-rear.png`, `before-vest-closeup.png` — H1.58 B2 renders, from the repo.
- `before-pendant-front.png`, `before-pendant-three-quarter.png` — H1.58 pendant.
- `vest-triposr-r192-front.png`, `-three-quarter.png`, `-side.png`, `-back.png` — my render of the downloaded GLB.
- `pendant-triposr-r192-front.png`, `-three-quarter.png`, `-side.png`, `-back.png`.
- `01-hi3d-uploaded.png` — the real reference uploaded to hi3d.pro, "Ready to generate".
- `04-hi3d-generate.png` — after pressing "Create 3D for Free": the Meshy sign-up page.
- `ref/preprocessed-{vest,pendant}-triposr.png` — the exact 512 px images TripoSR saw.

All model pictures are rendered by `render_glb.py` from the GLB on disk, on the
CPU. They are not screenshots of a vendor page.

### LÉLU's own viewer

`05-lelu-viewer-triposr-pendant.png` and `06-lelu-viewer-triposr-vest.png` are
screenshots of `docs/missions/h1-58/viewer/` — the real three.js r160 viewer —
loading the two downloaded GLBs. Both reported `ready`: pendant 37,144 triangles,
vest 70,984 triangles, one part each.

Two findings from that check:

1. **LÉLU can display a downloaded GLB today.** The viewer needed no change to
the loader; it only needed the file. The screenshots are of a copy of the viewer
with the model URLs pointed at the benchmark files, so no repo file was changed.
2. **TripoSR has no real-world scale.** The viewer prints `real size 1.0 × 0.5 ×
0.4 mm` for the pendant and `1.0 × 0.7 × 0.5 mm` for the vest. TripoSR exports a
unit-normalised mesh. Any production use needs a scale step, and the vest would
still need a size in millimetres before a fit can be checked.

The submit → track → retrieve path to a remote lane is **not** wired: the only
Forge client in the app (`src/core/forge/ForgeClient.ts`) speaks Meshy with a
paid server key, and `src/core/asre/foundry/*` has no three.ws provider. That
work waits on the key and on part 2's approval.

---

## 6. PHASE D — files, limits, and what I need

### Where the files are

```
docs/missions/3d-benchmark-part1/
  REPORT.md                  this report
  run_engine.py              harness for the public HF GPU spaces (7 engines)
  render_glb.py              CPU renderer + mesh measurement
  ref/                       reference crops, originals, TripoSR's 512 px inputs
  models/                    vest-triposr-cpu.glb, pendant-triposr-cpu.glb,
                             vest-triposr-cpu-r192.glb, pendant-triposr-cpu-r192.glb
                             (the H1.58 files stay where they belong:
                             docs/missions/h1-58/models/vest.glb and pendant.glb)
  shots/                     every picture named above
  logs/                      one JSON per attempted run, with the exact error
```

Source project files: the H1.58 builders themselves —
`docs/missions/h1-58/models/build_vest.py`, `build_pendant.py`, `vest_web.py`,
`lelu_geometry.py`, `lelu_render.py` (unchanged by this mission).

### What I could not test, and why

1. **three.ws Forge free lanes.** `POST /api/forge` → `401 sign_in_required`;
   MCP `forge_free` → `sign_in_required, retryable: false`. No image was ever
   submitted. Creating the account needs a human (email/OAuth).
2. **TRELLIS.2 anywhere.** Space refused anonymous use: `requested GPU duration
   (360s) is larger than the maximum allowed… Subscribe to Hugging Face PRO`.
   Local run impossible: README requires an NVIDIA GPU with ≥24 GB.
3. **Hunyuan3D-2.1 / 2.** Same refusal, `270s` requested. Local run needs 6–16 GB
   VRAM.
4. **Hugging Face ZeroGPU after the first two attempts.** `You have exceeded your
   ZeroGPU quota (120s requested vs. 171s left). Try again in 23:59:34.`
   Also down at the time: `stabilityai/TripoSR` (RUNTIME_ERROR),
   `cocktailpeanut/TripoSR` (RUNTIME_ERROR), `mukaist/Hunyuan3D-2` (PAUSED),
   `microsoft/TRELLIS` (CONFIG_ERROR), `davidvgilmore/hunyuan3d-lfs`
   (BUILD_ERROR).
5. **Needle Mesh Baker generation.** Export needs a paid licence; its image-to-3D
   needs a WebGPU desktop browser with 6 GB VRAM. Not free at the point of use.
6. **Hi3D.pro generation.** Its own button redirected to Meshy. Nothing to test.
7. **Commercial terms of three.ws free lanes per engine.** ToS §5 covers content
   ownership; the underlying engine licences are listed in the table, but no
   generated file exists to inspect for a watermark.
8. **LÉLU end-to-end integration.** Not built: no key, and Part 1 says not to
   change the application yet. The existing path is
   `src/core/asre/foundry/*` + `src/core/forge/ForgeClient.ts`; a remote lane
   would fit there once a key exists.

### What I need from Heru (one item)

**A free three.ws API key, saved as the project secret `THREE_API_KEY`.**
Make the account at `https://three.ws/register` (free, no card, no wallet), then
copy the key from `https://three.ws/dashboard/api-keys` and save it in Freebuff
under **Settings → Project settings → Secrets** as `THREE_API_KEY`. Do not paste
it in chat.

With that key I can run the real free lanes — TRELLIS on the NVIDIA L4 and
Hunyuan3D via their HF lane — on both products, at Draft/Standard only, and
finish the benchmark with real GLBs and timings. A free Hugging Face token
(`HF_TOKEN`, from `https://huggingface.co/settings/tokens`) is an acceptable
second option: it lifts the 60 s ZeroGPU ceiling so the official TRELLIS.2 and
Hunyuan3D Spaces answer.

Nothing else is needed, and nothing was spent.

---

# Part 2 — the client and the four proven causes

Date: 2026-12-14. Branch: `freebuff/808fbc2d96daf06beef2d77b`.
All geometry work is in `docs/missions/3d-benchmark-part1/gel/` (copies). Nothing
under `docs/missions/h1-58/` was edited, and the mission copy loads the H1.58
viewer unchanged except for its model paths.

## 1. The three.ws client

| file | what it is |
| --- | --- |
| `src/core/forge/ThreeWsForge.ts` | client: submit, poll, inline `done`, download, named errors, record |
| `scripts/forge-three-ws.ts` | runner: `--images`, `--out`, `--dry-run` |

The key is read by `readKey()` from `process.env.THREE_API_KEY` and from nowhere
else. It is never logged, never written, never put in a URL: `redact()` exists
so a printed record can be cleaned, and `describeRequest()` prints the literal
string `Bearer $THREE_API_KEY` in place of it. No key means
`ThreeWsForgeError("missing_key")` and stop — there is no local fallback in this
file, because a CPU model is not this service.

Request: `POST https://three.ws/api/forge` with
`{"image_urls":[1..6], "tier":"standard"}` and `Authorization: Bearer <key>`;
then `GET /api/forge?job=<id>` until `done`/`failed`, then the GLB. An inline
`done` with a `glb_url` and a null `job_id` is handled in the same path, with
`inline: true`. Every job records `path`, `tier`, `backend`, `wallMs`
(submit → bytes), `jobId`, `glbUrl`, `inline`, `bytes`.

Failures are named, not guessed: `sign_in_required` and `invalid_key` from the
401 body, `rate_limited` with `retryAfterSeconds` read from `Retry-After`
(seconds or HTTP date), `provider_unavailable` and `backend_unconfigured` from
the 503 body, `content_refused` from 422, plus `timeout` and `failed`. A failed
job never yields bytes.

Dry run, no key, real answer from the service (saved as
`shots/part2-threews-dryrun.txt`):

```
request this client sends:
{ "method": "POST", "url": "https://three.ws/api/forge",
  "headers": { "Authorization": "Bearer $THREE_API_KEY", ... },
  "body": { "image_urls": ["…/part2-vest-01-front.png"], "tier": "standard" } }

missing_key: THREE_API_KEY is not set. …

live answer without a key: HTTP 401
{"error":"sign_in_required","message":"Sign in to make a 3D model. A three.ws account is free.",
 "sign_in_url":"/login","api_keys_url":"/dashboard/api-keys"}
```

That is the whole path proven short of a real generation. `tsc` could not run
(`node_modules` is not installed here and `tsc` is missing); the script was run
with `tsx`, which transpiled and executed it. It has not been typechecked.

## 2. The four causes, before and after

All line numbers are in the forks under `gel/`.

| # | cause | before | after |
| --- | --- | --- | --- |
| 1 | one swept ellipse, a barrel | `build_vest.py:38` `DEPTH_RATIO = 0.5`, `solve_torso()` and `Surface.point`/`normal` with `A*sin, B*cos` (`:131-140`) | `:93` `A, B = 175.0, 135.0`; `:96` `SECTION` table (hip 1000 mm, waist 840, chest 980, shoulder 400 mm across, 16 mm lumbar inset); `:132` `section()`; `:143` `point_at()` with a 2.25 superellipse and separate front/back terms; `:187` `Surface.normal` from finite differences of that surface |
| 2 | gel clamped to a 3–4 mm sheet | `build_vest.py:232-236`, `thick = np.maximum(thick, 1.55)` | `:288` clearance-driven field, `:62` `BOSSES` (dock + six nodes), `:294` `np.clip(thick, 0.85, 4.60)`: **1.7 → 9.2 mm through, median 5.2, p95 7.7** |
| 3 | web is a mesh of struts | `vest_web.py:20-21` `WEB_T = 7.0`, `FEATHER = 2.6`; front `[6,6,6,5]` `rs=(22,34)` `gap=12` | `:20` `WEB_T = 4.4`, `:22` `FEATHER = 1.80`; `build_vest.py:721` front `[4,3,4,3]` `rs=(34,56)` `gap=9`; `:727` back `[3,3,2]` `rs=(44,68)`. Openings **45–111 mm** (were 23–36), coverage **0.77** (was 0.83) |
| 4 | opaque gel, BLEND only | `lelu_render.py:37-42` gel albedo with `alpha=0.78..0.88`, no transmission; `lelu_geometry.py:443-450` `alphaMode: BLEND` only | `lelu_render.py:55-73` `gel=True`, `transmission 0.86–0.96`, `thickness`, `attenuation`, `ior`, `tint`; `:569` `alpha_composite()` blends gel back to front; `:746` it runs. `lelu_geometry.py:439-458` writes `KHR_materials_transmission`, `KHR_materials_volume`, `KHR_materials_ior` **before** the alpha branch, so gel is never exported as BLEND |

Two artifacts found and removed on the way, both mine: the 1.2 mm pull of the
back face toward each opening (`:393` region) printed a comb of pale slivers
inside every hole, and the 3.4 mm rim bead was a second surface inside the
first under alpha blending. The bead radius is now 0; the rim is the sheet's own
1.7 mm fillet.

## 3. The models, reopened

Vest `models/part2-vest-new.glb` (opened twice: trimesh and its JSON chunk):

- **147,090 triangles, 385,136 vertices, 135 mesh objects, 68 materials**
- 11,115,708 B; bounds 392.0 × 426.0 × 285.9 mm
- `extensionsUsed`: `KHR_materials_emissive_strength`, `KHR_materials_ior`,
  `KHR_materials_transmission`, `KHR_materials_volume`
- transmission: `gel_neon 0.96`, `gel_mid 0.92`, `gel_deep`/`gel_jade 0.86`;
  `alphaMode BLEND` only on `glass_black`
- not watertight (the web is open by design); H1.58 was 140,918 tris,
  388,780 verts, 11,138,488 B

Pendant `models/part2-pendant-new.glb`: **35,661 triangles, 30,153 vertices, 328
parts**, 1,387,668 B, bounds 119.0 × 262.5 × 11.1 mm. Same palette written, so
the gel materials appear in the list even though no pendant part uses them.

## 4. What the pictures show

- `shots/part2-sheet-vest-old-vs-new.png` — H1.58 front beside part 2 front,
  same 1600 × 2000, same 1085 mm camera, fov 30, ss=2, same key light.
- `shots/part2-vest-01-front.png`, `-02-rear`, `-03-side`, `-04-three-quarter` —
  the new vest at the H1.58 rig.
- `shots/part2-lelu-vest-01-front.png`, `-02-back`, `-03-side`,
  `-04-three-quarter` — the real LÉLU viewer, pointed at the new GLB, with the
  transmission materials live in three.js (`gel_neon:transmission=0.96`).
- `shots/part2-sheet-vest-vs-reference.png` — `ref/reference-vest-sheet.png`,
  the new three-quarter render, and the viewer shot.
- `shots/part2-pendant-01-front.png`, `-05-closeup-bezel-emblem.png` and
  `shots/part2-lelu-pendant-01-front.png` … `-05-bezel-emblem.png` — the
  pendant in the viewer: copper bezel, dark inset window with the emblem, bail
  and jumper ring, the raised side sensor, and the control module at the rear.
- `shots/part2-sheet-pendant-vs-reference.png`.

## 5. Where it still fails, honestly

- The CPU render is not refraction. `alpha_composite` multiplies the backdrop by
  a per-thickness tint and adds a highlight and a rim; it shows gel through gel
  and through the far side, but it does not bend light the way
  `KHR_materials_transmission` does in three.js, where the same file reads as a
  pale translucent lime.
- A fine sawtooth still prints along some opening rims in the raster render. It
  is smaller than before the bead removal but it is there.
- The drips are thin fingers, not the reference's rounded lobes, and the
  openings are still separate petals; the reference merges them into one
  continuous web with a much heavier, wetter specular.
- The shoulder is a slope in the section, not a strap over the shoulder. The
  H1.58 straps were separate parts and were not carried over.
- The waist is only 20 mm narrower than the chest; the section is measured but
  the silhouette from the side still reads close to a cylinder.
- In the viewer the copper reads flat: three.js has no environment map in this
  page, so a metal has nothing to reflect.
- No real generation ran. `THREE_API_KEY` does not exist yet, so the client is
  proven only as far as the real `401`.

## 6. To run it when the key exists

```
THREE_API_KEY=… npx tsx scripts/forge-three-ws.ts \
  --images URL1,URL2,URL3,URL4 --out out/model.glb
```

It prints `job_id`, `path`, `tier`, `backend`, `inline`, `wall_ms`, `bytes`.

---

# Part 3 — safe for the repo, then wired in

Date: 2026-12-14. Branch: `freebuff/808fbc2d96daf06beef2d77b`.

## 1. The repo is sound

`npm ci` → **exit 0** (`docs/missions/3d-benchmark-part1/logs/` holds the logs).
`npx tsc -b --force` → **exit 2**, 9 errors, all before my work:

| file | errors | whose |
| --- | --- | --- |
| `src/core/projects/flagship/Specification.ts:982` | 1 | pre-existing |
| `src/core/projects/flagship/TestChecks.ts:104,128,168,169,170` | 7 | pre-existing |
| `src/core/projects/flagship/spec/PendantSpecification.ts:1767` | 1 | pre-existing |

My two errors were fixed: `ThreeWsForge.ts` reused `status` for the payload
string and the HTTP number (now `httpStatus`), and `let done` inferred too
narrow a type (now `ForgePayload`). Nothing in `src/core/forge/ThreeWsForge.ts`,
`scripts/forge-three-ws.ts`, `plugins/forge/productPipeline.ts`,
`plugins/productPipelineApi.ts` or `tests/product-pipeline.test.ts` errors.

Full suite (`npm test`) → see `logs/part3-tests.log`: **4191 tests, 4143 pass,
15 fail**. The log was captured before one fix: my part 3 journal wrote
`playbooks: []`, which `tests/self-change-awareness.test.ts` reads as the string
`"[]"`. The three journals are fixed. That test still fails, now on another
chat's `journal/2026-12-13-h1-58-straps.md`, which has the same `[]`; the
playbook test fails on `playbooks/cosmos-creative-runtime-integration.json`,
which has no `id`, `title` or `why`. Both are pre-existing and outside this
work, so I left them and named them.
The other failing names are in the log (`GenesisInterface` overlays, chat
durability/streaming, playbook wording, coat/catsuit nodes, provider-credential
workflow). None of them touch the files above.

`node_modules/` stays untracked; no model cache is committed.

## 2. The pipeline, wired in

`plugins/forge/productPipeline.ts` + `plugins/productPipelineApi.ts`, mounted
in both `server.ts` and `vite.config.ts` beside the Forge.

| route | what it does |
| --- | --- |
| `GET /api/products/backends` | what can generate, why, and which lane would run |
| `GET /api/products/ui` | the page that shows the lane, the reason and the progress |
| `POST /api/products/jobs` | `{name, kind, views[]}` → **202** at once |
| `GET /api/products/jobs/<id>?name=` | steps, progress, times, validation, reimport |
| `GET /api/products/file?path=` | the stored model, preview or final picture |

Order, as set: intake → view analysis → backend → generate → assemble →
validate → export → reimport → preview → final. Capability decides the lane:

- `three.ws` when `THREE_API_KEY` is set (key from the environment only).
- `procedural` (the measured generators in `gel/`) when it is not. Blender is
  reported as present or absent; it is not installed here, so export runs
  in-process and the job says so.

A person sees the lane on `/api/products/ui` before the run, and in the job
record: `backend`, `backendReason`, `backendFailure`, and one line per step.
If `three.ws` is chosen and then fails, the failure is kept by name
(`bad_request`, `sign_in_required`, …), the job becomes **`degraded`**, and the
procedural lane is named as the one that produced the geometry. It is never
reported as an equal result.

Real run of the procedural lane, recorded in `shots/part3-pipeline-job.json`:

| step | result |
| --- | --- |
| generate | 2,345 ms — 253,478 triangles, 703,244 vertices, 133 parts |
| assemble | 21 ms — 133 meshes, 133 primitives |
| validate | 31 ms — 253,478 triangles, 68 materials, mesh valid |
| export | 5 ms — 20,027,680 B |
| reimport | 33 ms — 253,478 triangles read back, sha256 `45863e9d22bb…`, matches |
| **preview** | **27,701 ms** (800×1000, ss=1) |
| **final** | **73,844 ms** (1600×2000, ss=2) |

The POST returns before any of that work runs; the steps are written to the
job file as they finish, so a page can poll while the model is built.

## 3. The visual gaps

| gap | before | after |
| --- | --- | --- |
| waist | 304 mm wide, 46 mm under the chest | **284 mm, 66 mm under a 350 mm chest** (`build_vest.py` SECTION row 120) |
| openings | separate petals, 23–36 mm, coverage 0.83 | petals meet: **11 petals → 7 voids** on the front, 7 on the back, widths 61–185 mm, coverage 0.75 / 0.69 (`gap=3.0`, `rs=(46,64)`) |
| drips | widest lobe 26 mm and 84 mm deep — a finger | **widest 40 mm and 52 mm deep**, tip power 3.4 / 0.55 for a bulb (`vest_web.py:drips`) |
| shoulder strap | gel ended at the panel edge | strap carried from H1.58 (`gel_strap`, `build_vest.py:660,734`) now meets a sloping shoulder (SECTION rows 245–306) |
| copper | flat paint in three.js | procedural equirectangular environment, prefiltered with `PMREMGenerator` (`viewer/app.js`) |
| rim sawtooth | bright teeth at every opening | **reduced, not removed** — see below |
| refraction | rasteriser tints instead of bending light | unchanged and stated: the rasteriser tints; three.js shows the file's real transmission |

Pictures, all real captures:

- `shots/part3-sheet-waist.png`, `part3-sheet-web-front.png`,
  `part3-sheet-hem-drips.png`, `part3-sheet-shoulder-strap.png`,
  `part3-sheet-rim-teeth.png`, `part3-sheet-copper.png`
- renders: `part3-vest-01-front.png`, `-02-rear`, `-03-side`, `-04-three-quarter`,
  `-05-closeup-web.png` (1600×2000, same 1085 mm camera, fov 30, ss=2 as H1.58)
- viewer: `part3-lelu-vest-04-three-quarter.png`,
  `part3-lelu-pendant-01-front.png`

## 4. The re-exported vest

`models/part2-vest-new.glb` (part 3 geometry, same file name the viewer uses):

- **253,478 triangles, 703,244 vertices, 133 parts, 68 materials**
- 20,027,680 B; bounds 392.0 × 426.2 × 285.9 mm
- `KHR_materials_transmission` on `gel_neon 0.96`, `gel_mid 0.92`,
  `gel_deep`/`gel_jade 0.86`, with `KHR_materials_volume` and
  `KHR_materials_ior`; `alphaMode BLEND` only on `glass_black`
- reimport read back 253,478 triangles and the same material count; sha256
  `45863e9d22bb…`

The triangle count went up from 147,090 because the panel grid went from
224×84 to 320×120 while chasing the rim teeth.

## 5. What still fails

- **The rim sawtooth is still there.** I tested three causes: mesh resolution
  (224×84 → 320×120), the Fresnel rim on back-facing triangles (now
  front-facing only), and the material band boundary that sat exactly on the rim
  thickness (moved from 1.8 to 3.0 mm through). None removed it. It is the cut
  rim's own triangles: the sheet is cut on the contour with one flat triangle per
  cell edge, and those triangles catch the light as teeth. A rounded rim bead
  was tried in part 2 and caused a different artifact under alpha blending. The
  honest fix is a bevel along the contour (a swept tube with its own shading
  pass) or a real renderer.
- **The rasteriser tints, it does not bend light.** `alpha_composite` multiplies
  the backdrop by a per-thickness tint and adds a highlight and a rim. A real
  refracted render would need a path tracer or a transmission pass: three.js
  does it in the browser in about a second per frame at 1000×1000 with 253 k
  triangles; Cycles (already available through the Blender lane when a Blender
  binary exists) would cost tens of seconds per still; neither is installed here.
- The straps read at the shoulder but do not continue down the back as clearly
  as the reference's webbing.
- The web is merged, but its strands are thick compared with the reference's
  thin, wet ribbons.
- The procedural lane ignores the reference pictures: it builds the product
  described by the H1.38 rows, not the object in the photograph. Only the
  three.ws lane consumes the views, and that lane cannot run without the key.
- No real three.ws generation ran. The lane is wired, capability-detected, and
  its failures are named; the key still does not exist.
