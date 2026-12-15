# H1.58 — Progress

## Step 0 — disk, before any editing

| Item | Size |
|---|---|
| `docs/` | 481 MB (kept; every drawing, report and plan) |
| `leluverse/` | 316 MB (kept; product assets) |
| `artifacts/` | 131 MB (kept; evidence) |
| `src/` | 12 MB |
| home folder | 28 KB total |
| rebuildable leftovers (`node_modules`, `.next`, caches, build output) | none present |

Free space before: **14 GB** of 67 GB. Nothing was removed: there was nothing
rebuildable to remove, and `models/qwen2.5-coder-7b-instruct-q4_k_m.gguf` is not
in this checkout. Free space after cleanup: **14 GB**. The numpy and Pillow
installs for the renderer took it to 9.2 GB, still far above the 2 GB floor, so
nothing else was touched.

## Step 1 — checkpoint, before any editing

The starting state was **not** what the handover said, and this is the first thing
that had to be fixed:

- Branch at handover: `freebuff/e042030e250fc7a6b244e990`
- HEAD at handover: `85000c80f64955e0ea68025c6e1a282c48c4198e` — a different line of
  work. That tree has no `docs/missions/h1-38`, no `EEG-PENDANT-SPEC.md` and no
  `ffc216dcc459c1f6bc9833fafc59f2b45f614e77`.
- The checkpoint commit exists on the remote as the tip of
  `refs/heads/mission/h1-20-operational-autonomy`:
  `ffc216dcc459c1f6bc9833fafc59f2b45f614e77`. It holds `docs/missions/h1-38` with
  both specs, the sheets, the drawings and the reports.
- Action taken: `git reset --hard ffc216dc…` on this chat branch, so all H1.58 work
  sits on the handover checkpoint. `85000c80` is still reachable on twelve remote
  branches, so nothing was lost.
- After the reset: HEAD `ffc216dcc459c1f6bc9833fafc59f2b45f614e77`,
  `git merge-base --is-ancestor ffc216dc HEAD` → `0`, working tree clean.
- Upstream: none configured for this branch.
- Remote: `origin  https://github.com/lapheezy/LeluV1.1.git` (fetch and push).

**Push test, run for real before any modelling:**

```
$ git push --dry-run origin HEAD
fatal: could not read Username for 'https://github.com': terminal prompts disabled
[exit 128]
```

That is an **authentication** failure, not protection and not network: plain `git`
has no credential helper here (`credential.helper` is unset, `gh` is not
installed) and prompts are disabled. A `GITHUB_TOKEN` is present in the
environment, but the sanctioned path is the repository tool, and it works:
`cloud_git push` returned `* [new branch] HEAD -> freebuff/e042030e250fc7a6b244e990`
and `git ls-remote origin` read back the checkpoint SHA. No token was written
into a file, a command or this log, and no force-push was used.

So the mission continued on the working push path, and every phase below is
committed and pushed with `cloud_git` and checked with `git ls-remote`.

## Step 2 — the render pipeline

Blender as a Python module is not available here and no route to it exists
without root:

- `python3 -m pip index versions bpy` → *No matching distribution found*: the
  wheels are `cp311`, this interpreter is 3.12.
- `libGL`, `libX11`, `libXrender`, `libXi`, `libSM` are all missing, so even a
  hand-built 3.11 environment could not load Blender headless.
- No GPU, no `libEGL`, no OSMesa, no X server.

So the pipeline is `models/lelu_render.py`: a numpy z-buffer rasteriser with an
orthographic shadow map, 3×3 PCF soft shadows, screen-space occlusion, a
metallic/dielectric shading model and an analytic studio environment, at 2×2
supersampling and 1600 × 2000 output. It renders the actual triangle meshes, so
every pixel is geometry. Two G-buffer exports (surface normals, and depth as
grey) are kept in `evidence/` as proof of that.

## Step 3 — what was built, with the basis of every number

Basis labels are H1.38's own: **observed**, **derived**, **proposed**,
**unresolved**.

### Pendant

| Feature | Value used | Basis |
|---|---|---|
| Teardrop body | 25 wide × 40 high, point radius 8 mm | **derived** as the convex hull of a 25 mm circle at the shoulder and an 8 mm circle at the point (ratios 0.63 observed, absolute values proposed) |
| Depth | 9.5 mm | **proposed** (`dim-proposed-depth`) |
| Frame wall | closed shell from the bezel to the cavity floor | **proposed** 1.1 mm |
| Copper bezel | 1.6 mm band, front face at the body edge | **proposed** (`dim-proposed-bezel`) |
| Inset glass | 21.6 mm tall window, 0.7 mm thick, rim 0.4 mm proud, dome apex 1.3 mm above the bezel | **proposed**, with a flag below |
| Cavity | 7.25 mm behind the inset, floor 2.8 mm behind the body mid-plane | **computed** (`dim-cavity-depth`) |
| Back plate | 1.1 mm, inset 1.0 mm from the outline | **proposed** (`dim-back-plate`) |
| Wall pad | 16.8 × 8 mm, 1.2 mm proud, on the left wall, gold contact 3 mm | **proposed** |
| Wall module | 11.2 × 12.5 mm, 1.6 mm proud, 6 mm button, two fasteners | **proposed**, with a flag below |
| Bail | 8.5 mm wide strap, 1.8 mm bore, brazed at the shoulder | **proposed** |
| Jumper ring | 6 mm OD, 1.2 mm wire, through the bail bore | **proposed** |
| Eyelet | 4 mm OD ring at the shoulder | **proposed** |
| Chain | 500 mm, 125 oval links 4 × 3 mm in 1.2 mm wire, hanging loop | **proposed** |
| Electronics mass | 18 × 12 × 0.8 mm board, 20 × 14 × 4 mm pouch cell in the cavity | **proposed** |

### Vest

| Feature | Value used | Basis |
|---|---|---|
| Torso section | ellipse 404.6 × 202.3 mm, perimeter 980.0 mm | **derived** from `d-v-101` with a **proposed** 0.5 depth ratio |
| Panel | 538 × 330 mm, two of them | **derived**: 538 = 490 finished + the 48 mm seam lap, and 490 + 490 = 980, which closes exactly |
| Cast segments | 281 × 177 mm, 12 mm lap, 2 × 2 per panel | **derived** (`d-v-139`, `d-v-140`, `d-v-138`) |
| Gel web | 16 mm strands, 3.5 mm skin, elliptical section | **proposed** (`d-v-107`, `d-v-109`) |
| Nodes | 34 mm across, 11 mm tall, 4 mm proud, 92 mm pitch, two 9 mm electrode domes | **proposed** (`d-v-111`…`d-v-124`) |
| Core module | 25 × 45 × 14 mm at the sternum on its dock, with a strap | **proposed** (`d-v-114`…`d-v-116`) |
| Silhouette | hem 0, side seam 250, shoulder 330, strap 55, neckline 170 wide | **proposed** (`d-v-102`…`d-v-106`) |
| Shoulder straps | 55 mm bands joining front to back over each shoulder | **proposed** (`d-v-104`) |

## Unresolved rows this model had to decide

These are conflicts inside H1.38, not gaps in this phase. Each is labelled, and
none of them was smoothed over:

1. `dim-window-height` **23.1 mm** would leave a **0.1 mm** bezel above the
   window, which contradicts `dim-proposed-bezel` **1.6 mm**. The model uses the
   bezel-governed window, **21.6 mm** (38.4 − 16.8). **Unresolved.**
2. `dim-glass-proud` **0.4 mm** and `dim-glass-rise` **1.3 mm** cannot both be
   measured from the same plane. The model puts the rim 0.4 mm proud of the
   bezel face and the apex 1.3 mm above the bezel face. **Unresolved.**
3. `dim-module-width` **12.5 mm** is wider than the **9.5 mm** body depth, so the
   module overhangs the wall by 1.5 mm on each side. Modelled as stated.
   **Unresolved.**
4. `d-v-105` **armhole depth 240 mm** cannot hold with `d-v-103` **seam height
   250 mm** on a **330 mm** vest: the join runs to 250, so the armhole above it is
   at most 80 mm. The model uses the seam-governed side opening. **Unresolved.**
5. **538 mm panel** against **2 × 281 mm** segments with a **12 mm lap**:
   281 + 281 − 12 = 550, not 538. The model builds the four segments at their real
   281 × 177 with 12 mm laps and trims them at the 538 × 330 envelope. **Unresolved.**
6. Chest **depth** has no row. The 0.5 depth-to-width ratio is **proposed by this
   phase**, not read from H1.38.
7. The **shoulder taper** (section narrows 22 % above the 250 mm seam) and the
   **neckline depths** (front 268, back 300 from the hem) have no row. **Proposed
   by this phase**, and named as such.

## Detail that is still missing from these models

Named so the captions cannot be read as a finished product:

- Pendant: no emblem or light-guide optics, no engraved "EEG SENSOR" legend, no
  gasket, no thread or fastener detail, no internal wiring, and the glass is
  opaque in this renderer (no transparency or refraction).
- Vest: no mannequin, no buckles or webbing (`d-v-118`, `d-v-119`, `d-v-136`,
  `d-v-137`), no inner liner, no LED glow, no wiring bus, and the binder and cast
  joints are simplified to one continuous border plus four offset segments.

## Delivered in this phase

| File | What it is |
|---|---|
| `models/pendant-assembled.png` | 1600 × 2000, shaded, plain background. 21 770 triangles, 166 parts. |
| `models/vest-assembled.png` | 1600 × 2000, shaded, plain background. 21 264 triangles, 133 parts, plus a neutral grey display form. |
| `models/pendant.glb` | Editable glTF binary, product only, 762 kB. |
| `models/vest.glb` | Editable glTF binary, product only, 1.1 MB. The grey display form is not exported. |
| `models/lelu_render.py` | The renderer: rasteriser, shadow map, occlusion, shading. |
| `models/lelu_geometry.py` | Lofts, tori, ribbons and the `.glb` writer. |
| `models/build_pendant.py` | The pendant, built from its H1.38 rows. |
| `models/build_vest.py` | The vest, built from its H1.38 rows. |
| `models/build_evidence.py` | One-shot build of every render and the manifest. 99 s end to end. |
| `models/MANIFEST.json` | Part list, counts, camera, and every dimension with its basis label. |
| `evidence/*` | Timestamped progressive renders, two G-buffer views, the cavity view, the vest from behind without the form, and the console log. |

**The grey form in the vest render is a display aid, not a product part.** It
carries no H1.38 dimension, it is excluded from `vest.glb`, and
`evidence/…-07-vest-back-no-form.png` shows the vest without it.

## Environment note on screenshots

This phase runs headless: there is no window server, so a screenshot of a 3D
modelling GUI is not possible here. The evidence therefore holds what the
environment can actually produce: timestamped progressive renders, the final
renders, the normals and depth G-buffer exports, the cavity view, and the build
console log (`evidence/build-console.log`).

# Phase 3 — detail pass and the defects the images showed (A + B)

Phase 2 delivered two shaded products. Phase 3 rebuilt the parts that read
wrong and added the detail the H1.38 rows ask for. Every fix below was found by
looking at a render, not by reading a number.

## Defects fixed, and how each one was found

| Defect | What the image showed | Fix |
|---|---|---|
| Bail read as a buckle | front and 3/4 views: a flat tab pushed into a slot in the shoulder | one tapered strap, 8.5 mm wide, 5.1 mm section at the root buried 7 mm inside the shoulder, tapering to a 3.2 mm eye; the 1.8 mm bore is a real wall (chamfered outer wall, bore wall, a face at each side) |
| Glass read as an opaque shade | front view: a flat violet panel | darker stack (guide albedo 0.055, smoke 0.26/0.24/0.36) and a real glass pass: screen-space refraction, Fresnel and a two-lobe highlight |
| Glass painted over the back plate | rear view: a black panel where copper should be | the glass composite now tests the opaque depth buffer before it draws (it had no depth test at all) |
| PCB visible through the body | side view at 90°: circuit traces on the outer wall | the body is surfaces only, so an inner skirt now closes the ring between the outer wall and the cavity wall |
| Moire hatch on the module and pad | side view: a fine stripe pattern on the raised plate | the plate is built from the wall run with its rims 0.06 mm inside the wall, and the shadow bias is 0.0038 × the shadow half-extent (it was 0.0016 and the near-tangent faces self-shadowed) |
| Jumper ring cut the eye | close-up: the 6 mm ring passed through solid plate | the ring's centre sits one ring radius in front of the eye, so its top arc passes through the 1.8 mm bore and nothing else |
| Shoulder straps read as folded plates | front view: two plates meeting at the shoulder | the straps are the same sheet as the panels and are joined to both edges, so the join is one material |
| Vest was five offset segments | front view: gaps between islands | one perforated net sheet per panel with strands at their real 16 mm width, plus a liner and a binder on every edge |

## Detail added in this phase, by row

Pendant: bezel face (`dim-proposed-bezel` 1.6), inset glass with a 0.4 mm proud
rim and a 1.3 mm dome (both flagged against each other), glass seat and cavity
wall, cavity floor, back plate with its rim, a 0.6 mm silicone gasket land,
light guide, lit emblem (cyan apex, violet circle and bar), the 1.8 mm bore with
its wall, the jumper ring, the eyelet, and 125 chain links that make the stated
500 mm loop.

Vest: one perforated gel net per panel, strand crossings continuous, a liner
behind the gel, binders on all four edges, the two strap sheets, two closures
with webbing and four-bar buckles, twelve node pucks with a bezel ring, two
electrode domes and a LED ring each, and the sternum module with its bus and
branch runs.

## Labelling

Nothing here is observed by measurement. The pendant frame outline is derived
from the described teardrop; every constant carries its row id in the builder.
The emblem's element sizes are proposed inside the 15.55 mm derived height. The
vest's node positions are the row values; the electrode spacing is proposed.

## The seven contradictions stay flagged

Unchanged from phase 2, and one more was found by building:

1. Window 23.1 mm tall vs the 1.6 mm bezel the same sheet gives.
2. Glass "proud 0.4" vs the 1.3 mm dome rise.
3. Module width 12.5 mm vs the 9.5 mm body depth: it must stand proud.
4. Vest armhole 240 mm vs a 250 mm seam on a 330 mm body.
5. Panel 538 mm vs two 281 mm segments.
6. Chest depth: no row; 0.5 of the width is proposed.
7. Shoulder taper 22 %: proposed.
8. **New:** a 6 mm jumper ring (1.2 mm wire) cannot pass a 1.8 mm bore in a
   3.2 mm plate. The ring is drawn threaded from the front face, which is the
   only placement that does not cross the plate; the pair of rows still needs a
   decision.

# Phase 3C — the photoreal view set

Fourteen images, 1600 × 2000 px each, plain background, one render per view
(`models/render_views.py`). Seven per product: front, rear, side, three-quarter,
two close-ups and one human-scale view. Every image was read before it was
kept, and `views/INDEX.md` records what each one shows and what is still wrong
in it.

Camera: 30° field of view, key light up-left-front, fill from the right, rim and
back light, one shadow map, screen-space occlusion, and a separate glass pass
with screen-space refraction, Fresnel and a two-lobe highlight.

| Product | Files | Pixels |
|---|---|---|
| Pendant | `views/pendant-01-front.png` … `pendant-07-human-scale.png` | 1600 × 2000 each |
| Vest | `views/vest-01-front.png` … `vest-07-human-scale.png` | 1600 × 2000 each |

The vest views carry the neutral grey display form, which is a display aid and
is not in `vest.glb`. The pendant human-scale view is the whole 500 mm chain and
not a neck, because a neck form is not part of the product.

## What the read found, and what was changed for it

- The emblem was too dim behind the glass: the tint multiplies what is behind it
  by 0.26, so its emission was raised to about four times the colour it should
  read on the outside. The glTF exporter carries that through
  `KHR_materials_emissive_strength`.
- The glass leaked a cyan sliver at the window's top edge from a too-strong
  refraction offset; the offset is 50 instead of 90.
- The screw heads on the module read as white pegs; they are now short dark
  heads that sit below the plate face.

## What is still wrong, in these images

Named so nobody reads the set as a finished product: the emblem has no bloom;
the pendant's pad and module break both silhouettes; the vest's neckline is wide
and low and the display form's neck is a plain cylinder; the shoulder straps read
as loops; the side closures show hardware as rods with rings; the gel strands
are prismatic; the nodes' bezel ring reads as a bar across the puck; and the
exploded and internal views are single-axis separations, not assembly drawings.

# Phase 3D — exploded and internal

Two views per product, 1600 × 2000 px each, made by moving real parts and by
removing real parts — no hidden surfaces are faked.

| File | How it was made | What it shows |
|---|---|---|
| `views/pendant-08-exploded.png` | each part group translated along z: glass 24 mm, light guide 15 mm, PCB 7.5 mm, cell −3 mm, gasket −19 mm, back plate −27 mm | the stack in order: glass, guide with the lit emblem, PCB, cell, frame, gasket, back plate, with the bail and chain above |
| `views/pendant-09-internal.png` | the back plate and the cavity floor are not built | the cavity from behind: frame wall, cavity wall, guide, PCB, cell, gasket land, bail and ring |
| `views/vest-08-exploded.png` | front panel +62 mm z, back panel −62 mm z, module and bus +118 mm z, closures ±86 mm x | the two panels separated, the module and bus pulled forward, the closures pulled out |
| `views/vest-09-internal.png` | the front gel sheets and the front binder are not built | the inside: liner, twelve node pucks, bus runs, module and closures |

What is still wrong: the pendant's exploded view is one axis, so the back plate
reads as a plain teardrop and the gasket as a thin loop; the vest's bus branches
stretch between the moved parts, so that image reads as a separation rather than
an assembly drawing; and the vest internal shows the pucks fixed to the liner
with no wiring to the bus.

# Phase 3E — glTF export and the interactive viewer

## Files

| File | Size | Contents |
|---|---|---|
| `models/pendant.glb` | 834 kB | 173 meshes, 23 596 triangles, 22 materials, product only |
| `models/vest.glb` | 2 477 kB | 769 meshes, 65 052 triangles, 22 materials, no display form |
| `viewer/index.html` | — | the page: two product buttons, slow spin, wireframe, size and part readout |
| `viewer/app.js` | — | three.js loader, orbit controls, studio environment, automatic framing |
| `viewer/three.module.js`, `viewer/addons/…` | 1.4 MB | three.js r160 and GLTFLoader, OrbitControls, BufferGeometryUtils, vendored so the page needs no network |
| `views/viewer-check-pendant.png`, `views/viewer-check-vest.png` | 2048 × 1536 | screenshots of the page with each file loaded |

## What the export carries

Every material keeps its base colour, metalness and roughness. Lit parts carry
`emissiveFactor` plus `KHR_materials_emissive_strength` (3.2 for the emblem), so
the emblem glows in a viewer and not only in the rasteriser. The cover glass is
`alphaMode: BLEND` at 0.42 with `KHR_materials_ior` 1.52; a transmission
material was tried first and rendered as a milky white panel in three.js, so the
export uses blended transparency instead.

## What the page does

It loads either file from `../models/`, frames it from its own bounding sphere,
casts a shadow on a floor, and orbits with damping and zoom. The panel shows the
real bounding size in millimetres, the triangle count and the part count, all
read from the loaded file — so the numbers on screen are the file's, not a
caption's.

Both files were loaded in the browser: pendant 118.9 × 264.1 × 12.5 mm,
23 596 triangles, 173 parts; vest 418.3 × 346.6 × 243.8 mm, 65 052 triangles,
769 parts.

## Serve it

The page needs an HTTP origin, not `file://`:

    cd docs/missions/h1-58 && python3 -m http.server 3002
    # open http://127.0.0.1:3002/viewer/index.html

## What is still wrong

The viewer's gel reads paler than in the renders because the liner shows through
it; the pendant's glass shows the emblem but without the rasteriser's refraction
detail; and the vest has no display form in the file, as intended, so it stands
as a garment shell.

# Phase 4 — the listed defects, each fixed and re-shown

Phase 3 was accepted as progress. This pass fixes what was listed, and every fix
is in an image that was read again afterwards.

| Defect | Cause | Fix | Where to look |
|---|---|---|---|
| Node bezel was a bar across the puck | a ring's plane was given the surface normal as one of its two axes, so the ring stood up through the puck | both ring axes now lie in the gel: a flat ring of R 18.1 around the 34 mm puck, 0.5 mm above it, plus the LED ring at R 19.2 | `vest-05`, `vest-06` |
| Closure hardware was flat boxes | four boxes, no hinge | round wire bars (R 1.8): two end bars, two side bars, a centre bar, a tongue, a keeper, a folded tail; the hinge is two knuckles on a 0.9 mm pin with a riveted plate; stitch rows inside both webbing edges | `vest-03` |
| Gel strands were flat plates with open ends | quad sheet with cut holes | every strand is a rounded tube (16 mm wide, 3.5 mm thick, elliptical section) with both ends closed by a fan cap; the four cast segments run 6 mm past their laps so the net is one piece | `vest-01`, `vest-06` |
| Emblem was flat neon | the glass tint multiplies what is behind it by 0.26 and nothing put light back | a bloom pass: emissive mask, blurred six times at quarter resolution, added back; the emblem now has a core and a falloff | `pendant-05`, `pendant-01` |
| Black band under the window | the frame had no front face below its window, so the window's lower edge opened into the empty shell | a front face is built from the outline below the window line (16.8 mm) at the bezel plane | `pendant-01` |
| Straps read as handles, vest read as a barrel | straps bridged over the top edge; the display form and liner were near white | the strap now starts and ends on each panel's own top edge (arch 2 mm, not 7); the form and liner are mid grey, so the gel is the subject | `vest-01`, `vest-03`, `vest-04` |
| Bail root step, bore off the arc centre, faceted section | the strap entered the shoulder as a thin fin; the bore sat 0.5 mm below the eye's arc centre; three points per corner | the root section is 7.8 mm deep and starts at y = 30.5 inside the shoulder; bore centre 43.9 mm, on the arc centre; five points per corner | `pendant-06`, `pendant-03` |
| Module face printed a moire hatch | its flat face sat 1.6 mm off a wall that curves about 0.5 mm over the plate's width, so the face dipped behind the wall near its edges | the module stands 2.4 mm proud. **Contradiction 3 stays open: the body depth is not changed** | `pendant-03` |

## Wiring, cells and boards

- Every front node has a conductor: a spine under the front gel from y = 66 to
  the module, one branch per node row at y = 90 and y = 165, and a 24 mm stub at
  each puck. They are visible through the holes in the assembly and plain in the
  internal view.
- The cell is a pouch with a can, a stainless wrap seam and a gold foil tab.
- The board carries five parts, a flex connector and four gold pins.
- The back panel has no module and therefore no harness; that is how the row
  reads, and it is still a gap in the design.

## `npm test`, exact result

`npm ci` installed 1002 MB from `package-lock.json`; free space stayed at 8.0 GB.
`npm test` ran 4186 tests: **4139 pass, 14 fail, 0 cancelled**, duration 898 s.
None of the 14 failing tests is in a file this phase touched. Their causes are
pre-existing in the tree, for example:
`leluverse/self/playbooks/cosmos-creative-runtime-integration.json` has no
`id`, `title` or `why`, which fails
`tests/self-change-awareness.test.ts:45`; and
`tests/credential-exposure.test.ts` fails on
`.github/workflows/contabo-provider-env.yml`. The journal and playbook added
this phase pass their own checks: the journal is well formed and names an
existing playbook, and every playbook step is a `note` with no script.

## Exploded and internal, re-shot

- **Pendant 08**: the stack now moves on two axes — glass +6 x / +24 z, guide
  +3 x / +15 z, board −3 x / +7.5 z, cell −6 x / −3 z, gasket −9 x / −19 z,
  back plate −12 x / −27 z. Every part keeps its order in the stack, so the
  separation still reads as one assembly.
- **Pendant 09**: the view is now the window with the cover glass, the light
  guide and the emblem left unbuilt. What is inside is visible: the green board
  with five parts, its black flex connector and four gold pins, and the pouch
  cell with its gold tab. Earlier this image was a cell-shaped box blocking
  everything, so it showed nothing worth looking at.
- **Vest 08**: front and back panels 62 mm apart on z and 18 mm on x, the module
  118 mm forward and 30 mm across, closures 86 mm out and 18 mm forward, straps
  26 mm up — three axes, and each part leaves its own joint rather than the whole
  garment sliding along one line.
- **Vest 09**: the front gel is unbuilt. Under it: the liner, twelve pucks, the
  harness (spine, two rows, one stub per puck), the module from behind and the
  closures from inside.
- The conductors are geometry: 1.2 mm flex rectangles on the gel's inner surface,
  so they show through the holes in the assembly and plain in the internal view.
  They do not connect to the back panel because the back panel has no module.

## The .glb files were rebuilt after the images

The render reads the builders directly, so the pictures were right while
`pendant.glb` and `vest.glb` still held the phase 3 geometry. `models/export_glb.py`
builds both and writes the two files and `MANIFEST.json` without re-rendering:
pendant 186 parts / 23,917 tris (879,844 B), vest 518 parts / 105,516 tris
(3,390,080 B). The two viewer screenshots in `views/` were taken against the
phase 3 export and are one export behind.

# Phase 5 — the three decisions, recorded, and the verdict pass

Heru decided the three open questions. They are the design of record from this
commit on, and every view below is built to them.

## D5-1 — Pendant module: inside the body, flush with the rear face

The body depth stays **9.5 mm**. Contradiction 3 is **closed** by this decision,
not by a deeper body. The module is 12.5 x 11.2 x 1.97 mm, inside the cavity,
against the cavity floor at z = -2.8, with its rear face at z = -4.81, which is
0.06 mm behind the back plate: flush in every way that can be seen or measured,
and 0.06 mm apart so the two faces cannot z-fight. The 12.5 mm dimension fits
across the cavity only. The button is a sealed disc sunk into that rear face and
the two screws are 0.06 mm heads in the same face, so **nothing of the module
stands proud of the front, the sides or the silhouette**. The 2.4 mm proud slab
and its moire hatch are gone.

## D5-2 — Vest gel: a skin with holes, not a lattice

One continuous cast gel sheet per panel: **3.5 mm skin**, **22 mm perforations**
on a **46 mm pitch** (about 21% open), and the **16 mm strands as raised ribs**
1.6 mm high on the surface. The sheet is a lattice of patches, all sampled on the
same 5-point boundary so neighbours share every vertex; a patch that owns a
perforation carries an annulus to a 20-gon of the hole radius with a closed wall.
The four cast segments, their 0.4 mm lapped steps and the ridge they printed at
the lap are all gone.

## D5-3 — Back panel power: one module, one spine, two seam bridges

There is **one sternum module**, on the front. The back panel carries a **spine
bus** at its centre, one branch per node row, one stub at every puck, and **one
seam bridge connector at each shoulder**. Each connector sits on its own panel;
the pair across a shoulder is what joins the front bus to the back spine. There
is no second module, and `vest-02-rear` shows the back without one.

## The rest of the visual pass

- **Straps**: a 55 mm band of flat webbing, 1.8 mm thick, which starts 6 mm below
  each panel's own top edge and rises over the shoulder crown at 326 mm. The old
  version passed u values where s values were expected, so two straps crossed the
  neckline as wires; that is fixed. The gel's top edge is now 268 mm at the
  shoulder, so the straps are the only thing over the shoulder and they read as
  straps, not loops.
- **Shoulder shape**: one smooth rise from the side seam and one long neckline
  scoop, so the two pointed horns of the back view are gone.
- **No display form** in any product view. The form's shoulder no longer pokes
  through the gel at the top left of `vest-02`.
- **Pendant rear plate**: marked with a triangle outline and three rules, raised
  0.12 mm in the darker copper, below the module and clear of it.
- **Bail eyelet**: `PN-25 eyelet` is removed. It sat behind the bail, duplicated
  the jumper ring and read as a blob; the ring through the bore is now the only
  link and the chain hangs from it.
- **Module bus and tail**: the bus runs down the rib 13 mm to the side of the
  module with a jog into it, and the tether is 26 mm instead of running to the
  neckline. The module, the tether and the bus are three short dark parts, not
  one strip down the front.

## Verdict pass

Every image in `views/` was re-shot at 1600 x 2000 and read again before this
section was written. The per-image caveats are in `views/INDEX.md`; the summary:

- Pendant: geometry, real size, exploded and internal views pass. The emblem's
  falloff is a stepped fringe at close range, the close-up framing cuts the
  bezel, and the glass edge shows the board as a thin green slot in the side
  view. The bail's jumper ring still covers part of the bore.
- Vest: the sheet, the holes, the ribs, the back spine and the straps pass as
  geometry. The straps read as flat blades from the front and the three-quarter
  rather than as webbing lying on a shoulder, `vest-06` no longer contains the
  seam its name promises, and a pale fin stands at the neckline centre.

# Phase 6 — the FAILs and the open defects

Built and re-shot: pendant 05 close-up reframed (8 deg, 82 mm) so the whole
bezel sits inside the frame with margin; the emblem now has four halo steps per
element; a raised copper lip and a rebate ring around the glass; the board and
cell reduced to 15.0 and 15.4 mm so they no longer press into the frame walls.
Vest: the module is hollow (shell, gasket, walls, board, four parts, two
connectors with pins, pouch cell with can, seam and tab, cover), and the internal
view leaves out its shell, cover, gasket and walls so the board is the subject;
every harness stub ends in a connector at its puck; vest-06 is reframed onto the
side seam closure; the back neckline is flat at 292 mm, so the pale fin and the
perforation in it are gone; ribs stop clear of the hem binder; the straps run up
the front, over the crown and down the back with a round rail on each edge, so
the turn is visible.

Still open after this pass, stated plainly:

- **Pendant:** the side view still shows a thin green and grey slot at the
  window's lower front, where a grazing sight line reaches the board and cell
  through the glass seat. The lip, the rebate and the smaller board did not close
  it. Cause not found; the side view is the evidence.
- **Vest:** the back panel's sheet has no perforations, only the patch seams,
  while the front panel has them. The hole rule is shared, so the difference is
  in the back panel's flat 292 mm top edge; the cause is not yet found.
- The strap's tether over the sternum module still reads as a bow-tie from the
  close-up.

# Phase 7 — the two FAILs, found by probe

**Pendant item 3.** The probe (`probe_pendant_side.py`) rasterises the side
camera and records the part and the material of every pixel, then casts a ray
through the slot centre. The ray hit `PN-05 main PCB` (material `pcb`) at
x = +7.50, y = 22.88, z = 1.80 and the pouch cell behind it, and it did **not**
hit the right wall at all: the wall ended at the PCB. The frame-only debug view
showed why: the right edge was missing one quad, 3.1 mm tall by 9.5 mm deep, at
y 21.5..24.6. `Mesh.add_grid` builds quads for i in 0..n-2 only, so a closed loop
lost its last column; every `loft` had that seam. `loft` now closes the loop
before the grid, which seals the frame wall, the cavity wall, the glass rim and
the back plate rim.

The same pass found a second, measured cause: `win2 = offset_loop(outline, BEZEL)`
moved the window ring 1.6 mm *outward*, so the glass (xmax 14.09), the light
guide (14.51) and the cavity wall all overhung the 25 mm body and the guide's
edge showed past the wall. The offset is now negative (window xmax 10.90) and the
guide sits 0.05 mm inside the window.

**Vest item 1.** The build now prints the two counts. Before the fix: front 0 of
81 patches, back 0 of 81 — the rule `my + r < min(d, top_m) - 10.0` could never
pass, because the patch is 41.25 mm tall and the hole 22 mm: the hole top
(mid + 11) always sat above (patch top - 10). The rule is now "the hole fits
inside its own patch with 2 mm of land, and 12 mm under the panel's top edge".
After the fix: front 60, back 60 — the same pattern and the same 46 mm pitch
on both panels, with 22 mm holes.

**Two smaller fixes.** The sternum tether was a `strip()`, which tapers to a
point at both ends, and on a 26 mm run the tapers met: it read as a bow-tie. It
is now a flat 12.5 mm webbing band closed by a 12.8 x 12 mm buckle with a centre
prong. The shoulder straps were 1.3 mm half thickness, 2.6 mm of webbing; they
are 0.85 mm half thickness, 1.7 mm.

Still open:

- The pendant's exploded view has a stray dark loop at the back plate (the chain
  path and the jumper ring overlap there); the internal view still shows the
  bail's root as a copper tongue inside the cavity.
- The back neckline is still a single point at the centre (y 292), not a scoop.
- The emblem's halo still reads as stepped plates, not a smooth falloff.

# Phase 8 — the clean-up pass

Five defects, each fixed and re-shot with a before copy at
`views/debug-before-*.png`.

1. **Vest back neckline.** `top_back` clamped the edge at 292 mm, which left a
   centre point between the shoulder crowns. It is now `top_edge(s, 252, span=70)`:
   268 mm at the crowns, 259.3 mm at the centre column, 252 mm at its lowest, a
   smooth scoop from seam to seam. The 110 mm span only gave 3 mm of drop on a
   490 mm panel, so the span is 70 mm for the back only.
2. **Pendant rear flange.** The back bevel offsets were positive, so the wall
   flared 0.8 mm out at the rear face. They are negative now, like the front
   bezel. Measured: body x ±12.49, rear rim ±11.69, **back plate ±11.50 = 23.00 mm
   wide**, gasket ±11.45. Everything is inside the 25 x 40 mm body.
3. **`pendant-08` stray loop.** Two causes: the 500 mm chain and the jumper ring
   had no explode rule, and the gasket kept an offset 9 mm in front of the plate
   and hung around it. Chain +34 y / +46 z, ring +20 y / +26 z, gasket travels
   with the plate.
4. **`pendant-09` bail root.** The strap started at y 30.5, nine mm down inside
   the cavity. It starts at 39.0 now, on the top wall, with a 6.6 x 2.4 x 6.2 root
   pad; the lowest bail vertex is y 38.1 and nothing hangs in the cavity.
5. **Emblem halo.** Four flat filled plates could not work: the gap between the
   guide face (4.40) and the glass seat (4.45) is 0.05 mm, so a stack either sat
   inside the guide or in front of the core. The glow is 16 concentric annuli on
   one plane 1.5 um behind the cores (cores always win) and 0.018 mm in front of
   the guide face, with a 16-level emission ramp whose floor is the level that
   matches the bare glass. The halo has no visible edge at the close-up framing.

Also changed: the sensor pad stands 0.45 mm proud, not 1.2 (its edge read as a
pale flap outside the silhouette in the rear and bail views), and the guide face
is 3 um proud of its top ring (coplanar, the two printed a moire comb).

Still imperfect after this pass:

- `pendant-03` shows faint horizontal tone bands across the body's side. They
  are the renderer's 512-px ambient-occlusion band seams, not geometry.
- The shoulder straps still read as two dark blades from the rear and the side.
- The 1:1 pendant view is dominated by the 500 mm chain; the product is small.
- `vest-05` tether and bus still read as one dark line down the front at a
  glance, although they are three separate runs.

## Phase 8, last correction

The emblem was 1.1 mm too high: the triangle's apex sat at y 39.53 and its outer
halo band at 40.73, past the window's 39.9 top and past the 25 x 40 body, so the
close-up showed a cyan tip on the bezel. The element is 0.90 x and 0.5 mm lower
now (apex 38.26, halo 39.33, window 39.9). Measured, not guessed.

# Phase 9 — render quality

1. **Moire comb.** Every view was already 2x supersampled: `render(..., ss=2)`
   rasterises at 3200 x 4000 and downsamples with a box filter
   (`img.reshape(H, ss, W, ss, 3).mean((1, 3))`). The comb survived that, so it
   was geometry, not aliasing. `PN-03 light guide face` now uses a `guide_face`
   material with 2 per cent of the emblem's emission in it, so the edge under the
   glass is a soft band and not a hard line. `pendant-01` and `pendant-05` are
   then drawn at ss=3 (4800 x 6000), which removes the residual dash. Those two
   take 109 s and 118 s, over the 90 s guide; I did not split them, because the
   renderer has no half-frame path and a split needs a stitched bloom. Say it
   plainly: they are slower, not split.
2. **Side tone bands.** The AO samples came from one generator that advanced band
   by band, so every 512-row band saw different directions and the estimate
   stepped at each boundary. The rotation is now a hash of the pixel coordinate,
   so the AO is a pure function of the depth buffer; 12 samples, per-pixel
   rotation. The bands are gone from `pendant-03`.
3. **`pendant-07`.** Re-framed at 2400 x 1600, dist 1030, target y 128. The 500 mm
   chain is fully in frame with margin and the product is 33 per cent of the
   height. The pendant reads at about 120 px tall.
4. **`vest-09` liner.** The `liner` material is 0.130 albedo at rough 0.96, not
   0.345 at 0.92. It reads as a matt inner skin; the back panel does not show
   through it.

Also: the bail close-up gets `shadow_half=30`, because the 500 mm chain forced a
shadow map that striped the strap with acne; and the whole set is re-rendered so
every view has the same AO.

Still imperfect:

- The shoulder straps read as two dark hooks from the front at 1:1 (`vest-07`)
  and as two blades from the rear. The turn is right; the silhouette is not.
- `vest-06` still shows faint shadow-acne hatching on the webbing under the buckle.
- The liner reads as a smooth grey shell rather than a woven fabric; it has no
  weave.
- `pendant-02`'s module panel is a plain plate with two screws and a button.

# Phase 10 - last shape pass

1. **Shoulder straps.** The strap was a constant-height arc from the front edge
   to the back edge. On a closed torso that arc goes round the *side*, so the
   band climbed 58 mm above the gel and read as a dark hook. It is three parts
   now: up the front face to that panel's own top edge, a 5.2 mm bridge straight
   across the opening to the back edge at the same x, and down the back face.
   - 40 mm wide at the shoulder (was 55), 1.7 mm thick, 0.7 mm rolled edges.
   - 120 mm of run on each panel, so each end is a band lying on the panel.
   - Highest point of the webbing: y 274.0, which is 6.0 mm above the 268 mm
     neckline crown. Nothing stands higher.
   - The run is 3.2 mm off the surface, because the panel carries 3 mm ribs and a
     1.7 mm band under a rib is invisible.
   - The run sits at x +-113 on the front and back faces, where the panel faces
     the camera; at the old +-170 it sat on the silhouette.
   - Vest envelope: 418.9 x 281.9 x 223.4 mm (was 333.9 tall). The strap no
     longer sets the height.
2. **`pendant-06`.** Camera moved from (22, 16, 40) to (10, 20, 72) with
   `shadow_half=42`, so the bezel's top edge is inside the frame and its
   highlight is not cut at the edge. The chain still leaves the frame at the top,
   which is what a close-up of a bail does.
3. **`pendant-08`.** The 500 mm loop cannot be framed beside the body at a
   distance that still reads, so in the parts view its links are coiled on their
   own axis (3 turns, 8 to 16 mm radius, 16 mm of rise) in a cluster 32 mm across
   at the top left. Every assembly part is in the frame now.
4. **`pendant-02`.** The rear module panel carries a service port: a steel bezel
   in four bars, a USB-C mouth 6.9 x 1.8 mm set 0.17 mm back inside it, a gold
   tongue and a charge LED above it. **Proposed**: no H1.38 row states a port;
   the sizes follow the USB-C shell (8.4 x 2.6 mm) and the 12.5 mm module face.
   The bezel stands 0.24 mm proud, so the pendant is 11.1 mm deep, not 10.9.

Also: `vest-06` gets `shadow_bias=0.022` (the acne hatch under the ladder buckle
is gone), and the whole vest view set is re-rendered for the new strap.

Still imperfect:

- `vest-06` at 2x zoom shows polygonal hole rims and flat shading on the panel
  faces; the tessellation is 12 segments per hole.
- The straps end in a straight cut 120 mm down each panel. They read as bands,
  not as stitched ends.
- The liner is a smooth grey shell; it has no weave at any zoom.
- `pendant-08` shows the port on the far side of the module, so the new port is
  only proved by `pendant-02`.

# Phase 11 - the polish pass

Heru accepted phase 10 and asked for the six imperfections in that list, in this
order. Each item has a before copy at `views/debug-before11-<name>.png`, taken
from `fd132bf8`.

1. **Vest form.** The section was one ellipse extruded from hem to shoulder,
   which is why every view read as a barrel. `shape(y)` now gives a width and a
   depth multiplier: 0.90 wide and 0.86 deep at the 120 mm waist, back to 1.000
   (the 404.6 x 202.3 mm ellipse, perimeter 980.0 mm, d-v-101) at 215..250 mm,
   and 0.930/0.905 at the hem, with the last 30 mm rolled 4 % under. A 8 mm bead
   R 4 mm at y -3 replaces the 16 mm flat hem binder, so the rim is a soft roll
   and not a drum edge. The front neckline fell 2 mm over its whole 170 mm width;
   it now scoops 34 mm below the 268 mm crowns (the back 22 mm) with zero slope at
   both ends. The surface normal is taken from the section's own taper, so the
   faces shade with the body. Waist, hem roll and neck depths are **proposed**;
   no H1.38 row gives them. Section at the waist: 364.1 x 174.0 mm, perimeter
   871.9 mm. The strap still tops out at 274.0 mm.
2. **Panel faces and holes.** Each patch was one flat quad on one normal and each
   perforation was a 16-gon. The sheet carries a normal per vertex sampled from
   the surface, each patch is a 10 x 10 grid on that normal, and the patch
   boundary loop has 10 points per edge shared with its neighbour, so the
   T-junction grid of dark lines at every border is gone. A hole patch runs 40
   boundary points to a 40-point rim with a lip that turns into the 3.5 mm wall.
   Skin 3.5 mm and the 1.6 mm ribs are unchanged. Hole count is 57 of 78 patches
   per panel (was 60 of 78): the deeper neckline removes three patch rows' worth
   of holes under the top edge. The 22 mm hole and 46 mm pitch are unchanged.
3. **Strap ends.** Each run ended in a flat 40 x 1.7 mm cut at 120 mm. A 20 mm
   half-round cap with a 0.45 mm bevel closes each end, six 2.4 mm thread
   stitches sit 10 mm above it, and the run moves from 130 to 145 mm from each
   seam, so the band clears the 18.1 mm node bezel by 2 mm. A horizontal rib that
   crosses a strap is cut under it: at 3.2 mm the strap's inner face is below the
   3.35 mm rib crown, and the uncut rib printed through the webbing as a pale
   step. Both ends are still 120 mm below the crown.
4. **Liner.** It was a smooth grey grid. It carries a 13 mm basket weave now,
   modelled into the liner's own surface: a two-way ripple of 0.62 mm on a 13 mm
   cell, with every vertex normal tilted by the ripple's own slope, so the weave
   is shading and shape on the liner, not parts laid on it. Proposed: no row
   gives a weave. The first attempt used separate thread ribbons 1.3 mm wide,
   0.5 mm proud of the liner; in `vest-03` and `vest-04` they drew as a forest of
   thin grey rods across the gel, so the weave moved into the surface and the
   121 thread parts per panel are gone. The vest build is 167,098 triangles and
   565 parts (was 181,980 and 928).
5. **Exploded chain.** The 32 mm heap is replaced by one flat spiral in the plane
   that faces the camera: 4.5 turns, radius 7 to 28 mm, 4.7 mm radial pitch for
   4 mm links. Every link keeps its place in the run and alternates flat and
   upright. The camera moves to 280 mm so the spiral and the parts stack both fit.
6. **Render time.** `lelu_render.render(win=)` draws a display-row window with
   the full-frame projection, and `render_tiles` stacks three windows with a
   72-row overlap and cuts them back. `pendant-01` and `pendant-05` are drawn at
   ss=3 in three tiles. Measured: pendant-01 tiles 42.5 / 57.0 / 39.2 s, total
   139 s (one pass: 121 s); pendant-05 tiles 44.7 / 61.0 / 44 s. Nothing over
   90 s. The tiled image equals a single-pass render of the same frame to a mean
   difference of 0.0126 grey levels (0.08 % of pixels over 2/255, at the frame
   edge and inside the glass), so framing and resolution are unchanged. The first
   attempt used the tile's aspect instead of the frame's and squeezed the pendant
   to a third of its width; the numeric comparison against the single pass caught
   it.

Also: `vest-06` keeps `shadow_bias=0.022` in `render_views.py`, so the fix is in
the script and not in a one-off command.

# Phase 11b - the repair

Heru opened the files at `95105165` and found the product had got worse in three
places. Each had one geometric cause.

1. **The skin was two sheets in one place.** Both panels ran at the same radius,
   so their 48 mm side-seam laps occupied the same space. The back panel is 1 mm
   under the front one now (`Surface(base=-1.0)`), so the lap passes under the
   outer skin. The binder band was 1.75 mm proud of the skin, so every edge drew
   a raised lip with a dark slot behind it; it is 0.25 mm proud now, which reads
   as one surface and still keeps it off the sheet's own face. Each sheet's cut
   edge was open, so a panel edge drew as a paper-thin blade with a 3.5 mm dark
   slot inside it; `sheet_edge` closes it with a 3.5 mm wall. The ribs were
   16 x 3.2 mm tubes with closed ends, so each one drew a hard silhouette and a
   dark slot and the rib grid read as raised plates: a rib is a cosine arch now,
   zero height and zero slope at both edges, fading to nothing over the last five
   samples at each end, so it is one surface with the skin. Crest height is still
   1.6 mm (d-v-143).
2. **The face carried the rim's normal.** The perforated patch is one ring of
   quads from its border to the hole rim, and I had given two of every four ring
   corners the lip normal, which is turned 42 degrees into the wall. Smooth
   shading then pulled the skin down across the whole land, so the panel read as
   foam. The ring carries the surface normal only and the wall keeps the rim
   normal, so the break is exactly at the rim. The boundary is 48 points
   (12 per edge) against a 48-gon rim drawn at even angles and paired to the
   boundary by angle rank, so the annulus does not twist. Plain patches are
   13 x 13 samples.
3. **The chain could not be a chain at 4 mm pitch.** 500 mm of chain at 4 mm
   links gave 125 links 4.0 mm apart, which is a link's own outer length, so no
   ring could reach through its neighbour and the spiral read as a scatter of
   washers. A 4.0 x 3.0 ring on 1.2 mm wire threads the next at 2.4 mm pitch, so
   the chain is 208 links (`LINK_PITCH = 2.4`, derived, not a spec row) and the
   spiral lays them 2.4 mm apart. The fix is in the chain, so the hanging views
   are chains too. The 3x views are drawn in four tiles now, not three.
4. **The profile.** The skin did change: the depth falls from 202.3 mm at the
   chest to 174.0 mm at the waist and the width from 404.6 to 364.1 mm. It is the
   silhouette now, because the binder is flush and the laps are under the skin,
   and on the 1:1 side view the outline narrows 5 % between y 215 and y 120. It
   does **not** read as the 13.7 % the section gives, and I cannot make it read
   within the lap budget: at the waist the outermost thing in the side view is
   the closure band and hinge at the seam, 17 mm out from a skin that has already
   fallen 28 mm. Changing that is a closure redesign, not a lap fix.

Still imperfect after this pass:

- The side-view outline at the waist is the closure hardware, so 1:1 shows a 5 %
  pinch where the section has 13.7 %. Named above; not fixed.
- A panel's cut edge is a 3.5 mm wall now, but it is still a wall: at 3x the side
  of the skin is a visible edge, and a cloth seam would have rolled it under.
- The ribs read as soft ridges at 1:1 and almost vanish at 3x; the crest is still
  1.6 mm, but the tangent edges removed the hard shadow that used to sell them.
- The soft hem is a bead, not a folded hem: it reads as a rolled edge from every
  view but it is a tube, not cloth turned under.
- The vest's neckline binder is 16 mm wide on all four edges, as d-v-107 gives
  the strand, so the neck opening still shows a thick pale collar at 1:1.
- The liner weave is a two-way ripple in the liner's own surface, not a thread
  path that goes over and under: at 2x it reads as a basket weave, at 1:1 as a
  fine grid of dots.
- `vest-10` is named "back three-quarter" but frames the front from above; that
  has been true since phase 7 and the camera is on record now.
- `pendant-08` shows the port on the far side of the module, so the port is still
  proved only by `pendant-02`.
- The pendant's exploded chain spiral is 56 mm across, so the parts stack is
  drawn smaller than in phase 10 to make room for it.

## Phase 11c — the five faults at `7fda9983`

Heru opened the real files. The three 11b repairs held; the five faults below
were all in the same pictures, and two of them were mine from 11b.

1. **Torn white shards and lumps.** A pixel probe at (1410, 1190) of
   `vest-01-front.png` named `V-02 back panel binder`: both panels' 16 mm binder
   runs ended on the same seam line 1 mm apart radially, so their 3.5 mm
   sections cut through each other. The runs sit on each sheet's own edge now
   (`SEAM_W - 8` .. `PANEL_W + 8`) and the back panel builds only its neck run,
   so each seam has one band. The pale *wisps* were a second, new fault: the
   rib arch's tangent edges lay exactly on the skin face and z-fought it. The
   arch starts 0.45 mm under the skin and crosses it. Proof:
   `debug-11c-item1-seam-before.png` / `-after.png` (450 x 860 crop of the right
   seam at 1:1) and `vest-01-front.png`.
2. **Mottled wisps and dark specks on the land.** The wisps were the rib edge
   above. The speck at each hole centre was the annulus: the rim was drawn at
   even angles and paired to the boundary by angle rank, which on a square patch
   makes one quad cross the hole. Every rim point sits at its own boundary
   point's angle now (48 points, 12 per edge), so every quad is radial. Proof:
   `debug-11c-item2-land-before.png` / `-after.png` and
   `vest-06-closeup-node-and-rims.png`.
3. **The waist.** Measured at the `vest-03` camera with the part-id probe: the
   outline is the shoulder strap at the chest and the **node bezel** at the
   waist (`V-01 node bezel 337,90`, `V-02 node bezel 245,90`), 722 px against
   673 px — 6.8 %. The closure band, hinge and buckles already follow the taper,
   because `point_u` applies `shape(y)` to everything built on it; they were
   never the blocker. What holds the outline out is the proud hardware on the
   front and back centrelines. I did not move it, and 1:1 shows 6.8 %, not
   13.7 %. Proof: `vest-03-side.png`.
4. **View names.** `vest-06-closeup-node-and-seam` is
   `vest-06-closeup-node-and-rims` (it frames a node and the rims, no seam) and
   `vest-10-back-three-quarter` is `vest-10-high-front` (it frames the front from
   above). The old files are deleted, the index is updated.
5. **`pendant-08`.** The port is on the body at z −5, and the module that leaves
   through the rear, the back plate and the pouch cell each stood between the
   camera and it. The module now slides 52 mm aside, the four stack layers fan
   74 mm to its side, the plate and gasket drop 86 mm, and the view is seen from
   the port's side at azimuth 196 deg. Measured against the full depth buffer:
   334 port pixels, 100 % unoccluded. Proof:
   `debug-11c-item5-pendant08-before.png` / `-after.png`,
   `pendant-08-exploded.png`.
6. **Viewer.** Both page images were opened after the last renders:
   `viewer-check-vest.png` and `viewer-check-pendant.png`.

The 13 checks pass at this build: vest 183,500 tris / 434 parts,
417.9 x 280.9 x 217.1 mm; pendant 35,661 tris / 328 parts, 119.0 x 262.5 x
11.1 mm; holes 56 + 58; GLB 7.19 MB + 1.39 MB.

Still imperfect after this pass:

- The side outline at the waist narrows 6.8 %, not the section's 13.7 %. The
  blocker is named above: the node bezels and the module cover on the front and
  back centrelines, not the closure.
- A panel's cut edge is still a 3.5 mm wall, not a rolled cloth seam.
- The ribs read as soft ridges at 1:1 and nearly vanish at 3x.
- The hole rim wall shows its 48 facets at 3x.
- The soft hem is a bead, not a folded hem.
- The neckline binder is 16 mm wide, so the neck opening shows a pale collar.
- The liner weave is a ripple in the liner's surface, not a thread path.
- `vest-08` bus branches stretch between the moved parts; `vest-04` straps still
  read as ears.
- `pendant-08`: the back plate is cut by the frame's bottom edge, and the chain
  spiral reads as a flat roll.
- `pendant-07` and `vest-07` show the products with no body for scale.
- `viewer-check-pendant.png` shows a thin stray line on the floor to the right
  of the pendant (present in the page, not in the renders).

## Phase A — pipeline audit, reference intake, baselines

Heru reopened H1.58 because the delivered vest is not the supplied concept. This
phase changed no geometry. It read the code and wrote down what the code does.
`PHASE-A-AUDIT.md` is the record.

**The audit.** The pipeline has no reference stage at all: no model script opens
an image, a spec JSON or a reference file, and `MANIFEST.json` has no fidelity
field. Geometry is a hand-written triangle-soup library over an ellipse solved
for the 980 mm chest (`build_vest.py:91-102`), swept in height. The vest's
openings are one Ø22 mm circle per 41.5 x 42.5 mm patch (`:64-65`, `:315-346`),
and the "web" is a 1.6 mm rib on a closed sheet (`:68`, `:249-301`). The
pendant's emblem ratios are six literals (`build_pendant.py:257-260`), its side
features are `y` spans on the outline (`:116-131`), and its module is a rear box,
not a right-wall module (`:503`). Materials survive export with loss: glass
becomes 42 % alpha (`lelu_geometry.py:443-445`), and no texture map exists.
Assembly has no hierarchy: parts are world-space vertex lists with names.

**One new fault, proved numerically.** The chain's lowest link is at y 63.98 mm
and the bail ends at 45.9 mm, so the necklace has an 18.08 mm gap.
`build_pendant.py:343` centres the loop at a fixed 162.5 while `:334-338` samples
it from `start_y`. The phase A front and side baselines show the gap.

**Reference intake.** `reference/MANIFEST.json` lists the 13 views the
reconstruction needs: 6 of the vest, 7 of the pendant, including the web
close-up, the worn view and three pendant macros. Received 0, missing 13. The
two 2026-12-11 chat pictures are recorded as seen and not held, with
`verifiedObservations` 0.

**Reference reading, rebuilt.** `reference/reference-reading.json` carries 19
facets: 0 observed, 13 estimated, 3 proposed, 3 unresolved. The nine H1.37
corrections are carried with their honest tag, and each one now names what the
model does with it: five are built, one is half built (the chain is the right
link size but hangs 18 mm off the bail), and the irregular web is not built at
all.

**Baselines.** `models/render_baseline.py` renders six views per product at one
rig: front, rear, left, right, three-quarter and top, 1200 x 1500, ss 2, same
target and distance within a product. The files are `views/baseline-*.png`. The
pendant rig frames the whole necklace, so the body is small; the vest rig is the
same 1085 mm used by the view set. No geometry changed, so the 13 checks at
`594ea37f` still describe the model.

**Harness.** `reference/FIDELITY-HARNESS-PLAN.md` is a plan only: per-facet
metrics, per-view pass rules, a calibration step, and three negative controls
that the harness must reject before it may pass any model. It prints no
aggregate score.

Still imperfect, and now on the record as blockers rather than as polish:

- No reference file exists, so no observed tag and no fidelity claim is possible.
- The vest's construction is wrong at the concept level: round holes, not cells
  between strands. This is the fault that reopened the mission.
- The pendant has no right-wall module and no brazed eyelet, and its chain is
  detached by 18.08 mm.
- `views/INDEX.md` reported the viewer counts of an earlier build (25,701 tris,
  245 parts for the pendant); it now reports the `594ea37f` export.

# Phase B — the vest rebuilt from the sheet

The old builder is in git history at `75eaa805`; this phase replaces it. Gone
from `models/build_vest.py`: `strand`, `_patch_boundary`, `gel_sheet`,
`sheet_edge`, `gel_ribs`, `liner_sheet`, `binder`, `hem_bead`, `back_harness`,
`strap_tip`, `stitches`, `torso_form`, `node`, `closure`, `core`,
`shoulder_bridge`. In their place: `web_panel`, `sensor_node`, `pod`,
`square_buckle`, `webbing_belt`, `gel_strap`, `ellipsoid`, `_frame_at`,
`body_form`, and a new module `models/vest_web.py` that holds the seeded layout,
the coverage field, the drip profile and the void labeller.

## What the web is now

`vest_web.layout` places two to three rows of irregular openings from one seed,
with per-opening radii, tilt, a three-lobe radial wobble and a minimum gap; it
rejects any cell that would leave a strand thinner than `min_gap`. `coverage`
is a smoothstep of the signed distance to the nearest opening, so an opening's
edge is a curve, not a cell boundary. `web_panel` marches that field at
`cov >= 0.35`, cuts each cell on the contour by interpolating the crossing on
each edge, and builds one polygon per inside run, so a saddle cell gives two
separate pieces and never a bow-tie. The surface is two sheets 7 mm apart at a
strand crown, closed by a rounded 0.5 mm bead on the contour, and the two sheets
are never nearer than 1.5 mm (a 0.75 mm floor on the half thickness) so they
cannot z-fight.

Seed: **20261213** (front), 20261222 (back, seed + 9). Recorded in
`models/vest_web.py` and asserted by `test_seed_is_fixed_and_reproducible`.

## Dimensions, and what each one is

| Value | Label | Source |
|---|---|---|
| chest 404.6 mm across, waist 364.1 mm, perimeter 980 mm | spec | H1.38 vest specification, given by the owner |
| shoulder crown 268 mm (d-v-144) | spec | H1.38 row, kept from phase A |
| panel width 538 mm (490 + 48 lap), seam 48 mm | derived | from the perimeter and the seam row |
| chest depth 0.5 x width | proposed | no H1.38 row states depth |
| strand thickness 7 mm at the crown, 1.5 mm at a rim | estimated | from the sheet's strand-to-opening proportion |
| grid 2.26 x 2.86 mm (224 x 84 cells over 506 x 240 mm) | computed | build parameter |
| front opening radii 30–56 mm, back 58–80 mm | proposed | chosen to match "large irregular rounded" |
| coverage 0.77 front, 0.76 back | computed | `WEB_STATS` |
| drip width 60–88 mm, depth 15–66 mm | estimated | sheet: "about a palm wide, longest at centre front" |
| pod 42 x 60 x 16 mm, emblem 11 x 5 mm | estimated | sheet proportion against the chest |
| sensor diameter 21 mm, ring 3.8 mm | estimated | sheet proportion |
| buckle 42 x 32 mm, bar 6 mm, two per side | estimated | sheet proportion |
| armhole floor 200 mm at the seam | estimated | sleeveless cut, no H1.38 row |
| form inset 5.5 mm | derived | half of 7 x 1.55 mm, the deepest strand |

## Mesh checks run

`test_vest_phase_b.CleanMesh`: no NaN or inf in any position or normal; every
part carries triangles; every front web vertex is within 9 mm of a sampled
torso section at its own height (measured, 0.0 mm for the web sheet and up to
the strand thickness at a rim); the thick sheet's normals face out (mean
dot > 0.2 against the radial direction); the minimum rim thickness is 1.5 mm.
The rim polygon inspector found 0 polygons with a vertex outside the contour.

## The harness, and its controls

`models/fidelity.py` masks a render on background, then compares IoU, edge
distance mean and p95, area ratio and centroid offset. `fidelity_controls.py`
runs it at one rig on four pairs; the header states that 0 reference files
exist, so no number is a fidelity score:

| Pair | Result | IoU | edge mean | p95 | area | centroid |
|---|---|---|---|---|---|---|
| new vs new | pass | 1.0000 | 0.0000 | 0.0000 | 1.0000 | 0.0000 |
| old 75eaa805 vs new | must fail, fails | 0.9328 | 0.0154 | 0.0542 | 1.0396 | 0.0131 |
| mirrored in Z | must fail, fails | 0.9426 | 0.0211 | 0.1317 | 0.9891 | 0.0030 |
| scaled 1.2x | must fail, fails | 0.8096 | 0.0487 | 0.1471 | 1.1730 | 0.0599 |

## Round 24 — openings and drip tips on the settled measure

The settled measure is `outline_table.scaled_iou` on the filled silhouettes of
the straight-on orthographic mask (`ortho_measure.py`) and the hand-cut sheet
mask, scaled to the sheet height and aligned top and centre. The best tree
before this round: whole **0.7171**, bands **0.7691 / 0.2763 / 0.2023**.

| Change | Whole before | Whole after | Kept |
|---|---|---|---|
| Close the 17 front ovals (front solid) | 0.7171 | 0.7148 | no |
| Cut bay 1 (largest, 24,440 px) | 0.7171 | 0.7168 | no |
| Cut bay 2 (11,445 px) | 0.7171 | 0.7175 | briefly, then removed (merged two petals, broke 2 tests; lowered whole after drips) |
| Bays 3-17 | 0.7175 | 0.7168-0.7175 | no |
| Cut bay 18 (205 px) | 0.7175 | 0.7177 | briefly, then removed (lowered whole after drips) |
| Drips to the mask's tips and widths, x on the surface s | 0.7177 (with both bays) | 0.7268 | yes (final without bays: 0.7273) |

Final: whole **0.7273**, bands **0.7531 / 0.4356 / 0.3103** against the
baseline **0.7171 / 0.7691 / 0.2763 / 0.2023**. `ortho_measure.py` now prints
this score and writes the difference picture. Tests: 42, OK.

## Round 25 — the web score counts the openings

`ortho_measure.py` now prints three numbers. **Silhouette** is the old
filled-outline number (whole and three bands), kept as a guard: it must not
fall more than 0.01 below 0.7273. **Web IoU** is the same aligned orthographic
front mask with every hole kept, against the sheet's cleaned gel mask (sheet
gel & hand cut, 624 x 825, 195,970 px). From this round a change is kept only
if web IoU rises. **Bay agreement** is how many of the sheet's 18 bays have a
model hole within 15 % of the bay's area and within 15 % of the bay's
equivalent radius `sqrt(area/pi)` around its centre. Silhouette can no longer
hide a wrong pattern.

Rebaseline on the same camera and mask rule:

| Tree | Silhouette | Web IoU | Bay agreement | Web px (sheet/model/inter/union) |
|---|---|---|---|---|
| `329e13d9` (current before round 25) | 0.7273 (0.7531 / 0.4356 / 0.3103) | 0.4434 | 0/18 | 195970 / 301775 / 152910 / 344835 |
| `d2e962ca` (earlier best) | 0.7171 (0.7691 / 0.2763 / 0.2023) | 0.4500 | 0/18 | 195970 / 326262 / 162067 / 360165 |

Step 3: close the 17 front ovals (front web solid) — silhouette 0.7203, web
IoU 0.4638, bay 0/18. **Kept** (web +0.0204; silhouette within the 0.01 guard).

Step 4: cut the sheet's 18 bays, largest first, one at a time. Each kept bay is
cut through both gel layers at its own clean-mask position and size; its grid
mapping now uses the body centre in the aligned 624 box (x = 308) and the
fitted row-width profile, so it lands where the clean mask shows it. Sensor
nodes that collide with a kept bay move to the nearest free web spot; the
pendant is untouched.

| Bay | Area px | Web IoU before -> after | Silhouette | Bay agreement | Result |
|---|---|---|---|---|---|
| 1 | 24440 | 0.4638 -> 0.4965 | 0.7218 | 1/18 | kept |
| 2 | 11445 | 0.4965 -> 0.5139 | 0.7226 | 2/18 | kept |
| 3 | 10508 | 0.5139 -> 0.5276 | 0.7224 | 3/18 | kept |
| 4 | 6933 | 0.5276 -> 0.5379 | 0.7223 | 4/18 | kept |
| 5 | 6520 | 0.5379 -> 0.5466 | 0.7005 | 4/18 | reverted: silhouette below 0.7173 guard |
| 6 | 5444 | 0.5379 -> 0.5439 | 0.7092 | 4/18 | reverted: silhouette below 0.7173 guard |
| 7 | 5317 | 0.5379 -> 0.5454 | 0.7220 | 5/18 | kept |
| 8 | 2535 | 0.5454 -> 0.5470 | 0.7168 | 5/18 | reverted: silhouette below 0.7173 guard |
| 9 | 2484 | 0.5454 -> 0.5466 | 0.7214 | 5/18 | kept |
| 10 | 2451 | 0.5466 -> 0.5447 | 0.7231 | 5/18 | reverted: web fell |
| 11 | 1879 | 0.5466 -> 0.5490 | 0.7214 | 6/18 | kept |
| 12 | 1830 | 0.5490 -> 0.5355 | 0.7107 | 6/18 | reverted: web fell |
| 13 | 1826 | 0.5490 -> 0.5503 | 0.7211 | 6/18 | kept |
| 14 | 1515 | 0.5503 -> 0.5499 | 0.7207 | 6/18 | reverted: web fell |
| 15 | 1316 | 0.5503 -> 0.5468 | 0.7225 | 6/18 | reverted: web fell |
| 16 | 662 | 0.5503 -> 0.5492 | 0.7226 | 6/18 | reverted: web fell |
| 17 | 232 | 0.5503 -> 0.5505 | 0.7210 | 6/18 | kept |
| 18 | 205 | 0.5505 -> 0.5506 | 0.7207 | 6/18 | kept |

Final kept bays: **1, 2, 3, 4, 7, 9, 11, 13, 17, 18**. Final silhouette
**0.7207** (bands **0.7471 / 0.4362 / 0.2748**), web IoU **0.5506** (was
0.4434), bay agreement **6/18**. Web pixels: sheet 195,970; model 254,417;
intersection 159,922; union 290,465; red 94,495; blue 36,048.

Three tests updated because they asserted the old front petal layout:
`test_the_front_petals_number_16_to_19` now asserts the front has no old layout
cells and cuts the sheet bays; `test_the_back_petals_number_12_to_16` now
allows the fewer back openings after the through-bays; and
`test_the_bead_is_round_and_at_least_7_mm_across` now checks one swept bead per
remaining layout cell and zero old front beads. Tests: 42, OK.

## Round 26 — batch bays, clean-mask outline front, bay table

Task 1 (on the round 25 tree, before the outline): all 18 sheet bays cut in one
batch gave web IoU **0.5511** (was 0.5506), silhouette **0.6722** (guarded:
not below 0.7107), bay agreement 6/18; pixels 195970 / 235554 / 153313 /
278211 (sheet / model / inter / union), red 82241, blue 42657. Greedy
removal: bays 10, 12, 14, 15 and 16 raised web IoU one at a time
(0.5511 -> 0.5548 -> 0.5623 -> 0.5627 -> 0.5667 -> 0.5689); none of the
other 13 raised it, and a second pass removed nothing. The 13-bay batch
(1,2,3,4,5,6,7,8,9,11,13,17,18) had silhouette 0.6761 (bands 0.6995 / 0.4264
/ 0.2789), so it failed the silhouette guard and was not kept.

Task 2: rebuilt the front panel from the clean mask's own outer contour:
contour 310 points (raw 6258, RDP eps 2.844), wrapped onto the torso at a
uniform 412/825 mm/px mask scale; panel 2.5 mm in front of the torso, back
1.0 mm (thickness 1.5 mm) with walls on every cut edge; 49,745 solid grid
cells, 18/18 bays open, drips from the mask's own tip outline, pendant
untouched. Other gel parts (back panel, straps, separate drip capsules) were
trimmed to the clean gel mask so they cannot fill bays or stand outside the
outline (55,768 triangles removed). After build and fit, of **105,942 panel
points**, **0 are behind the body**, **0 are at z <= 0**, minimum z 47.115 mm.

Final kept tree (all 18 bays): silhouette **0.9688** (bands 0.9756 / 0.8907 /
0.8624), web IoU **0.9358** (was 0.5506), bay agreement **16/18**. Web
pixels: sheet 195,970; model 205,208; inter 193,934; union 207,244; red
11,274; blue 2,036. Removing bay 14 or bay 17 alone lowered web IoU, so the
all-18 batch stays.

| Bay | Sheet px | Model hole px | Ratio | Centre mm | IoU | Match |
|---|---|---|---|---|---|---|
| 1 | 24440 | 24347 | 0.996 | 0.2 | 0.976 | YES |
| 2 | 11445 | 11172 | 0.976 | 1.1 | 0.949 | YES |
| 3 | 10508 | 10422 | 0.992 | 0.8 | 0.963 | YES |
| 4 | 6933 | 6900 | 0.995 | 0.5 | 0.952 | YES |
| 5 | 6520 | 6306 | 0.967 | 0.1 | 0.961 | YES |
| 6 | 5444 | 5297 | 0.973 | 1.1 | 0.936 | YES |
| 7 | 5317 | 5210 | 0.980 | 0.7 | 0.953 | YES |
| 8 | 2535 | 2242 | 0.884 | 2.0 | 0.816 | YES |
| 9 | 2484 | 2448 | 0.986 | 0.8 | 0.920 | YES |
| 10 | 2451 | 2344 | 0.956 | 0.3 | 0.932 | YES |
| 11 | 1879 | 1740 | 0.926 | 1.6 | 0.853 | YES |
| 12 | 1830 | 1758 | 0.961 | 1.2 | 0.899 | YES |
| 13 | 1826 | 1680 | 0.920 | 1.0 | 0.848 | YES |
| 14 | 1515 | 1163 | 0.768 | 1.0 | 0.768 | no |
| 15 | 1316 | 1274 | 0.968 | 0.3 | 0.943 | YES |
| 16 | 662 | 632 | 0.955 | 0.4 | 0.928 | YES |
| 17 | 232 | 276 | 1.190 | 0.8 | 0.808 | no |
| 18 | 205 | 178 | 0.868 | 0.4 | 0.850 | YES |

No bay is now in the wrong place by the centre rule (worst centre offset 2.0
mm, bay 8). Bays 14 and 17 miss only the area tolerance: bay 14's hole is 23 %
too small (ratio 0.768, centre 1.0 mm), bay 17's is 19 % too large (ratio
1.190, centre 0.8 mm).

Three changed tests reviewed (old -> new, both in `test_vest_phase_b.py`):
- Front petals: old `self.assertTrue(16 <= n <= 19)` on front petals -> new
  `front cells == 0` plus `assertTrue(16 <= len(FRONT_BAY_CUTS) <= 19)`; claims
  no old petal layout and the sheet's 18 bays (tolerance), not an exact build
  list.
- Back petals: old `assertTrue(12 <= n <= 16)` -> new `8 <= n <= 12`; claims
  the sheet's through-cut bays leave fewer long back openings (10 measured).
- Bead: old `assertGreaterEqual(st['beads'], 12)` every panel -> new front
  `beads <= 2` (clean-outline front has no old petal rim) and back
  `abs(beads - cells) <= 1`; claims sheet-outline front vs remaining back cells
  with tolerance.
Tests: 42, OK.

Views: `views/round26-01-front-ortho.png`, `round26-02-diff.png`,
`round26-03-side-wrap.png`, `round26-04-closeup-bays-14-17.png`.

## Round 27 — full vest on the body, solid straps, bays 14 and 17 fixed

Round 27 replaces the old `Surface`-based front panel with a torso-loft body
profile built from the clean-mask grid, adds a real back panel mapped onto the
same torso with its full 14-cell opening layout, and builds four solid gel
strap bands (two per shoulder) joining the front and back panels.

### Before / after the three guards

| Number | Round 26 | Round 27 | Guard | Result |
|---|---|---|---|---|
| Fill silhouette IoU | 0.9688 (bands 0.9756 / 0.8907 / 0.8624) | **0.9681** (bands 0.9739 / 0.8962 / 0.8817) | >= 0.968 | holds, margin 0.0001 |
| Web pattern IoU | 0.9358 | **0.9456** | >= 0.935 | holds |
| Bay agreement | 16 / 18 | **18 / 18** | >= 16 / 18 | holds |

No change was kept that lowered a guard below its threshold. The silhouette
did dip 0.0007 from round 26 (0.9688 -> 0.9681) while staying above the 0.968
guard; the pattern rose 0.0098 and bay agreement rose to 18/18.

### Front panel on the body

`models/mask_outline.py` now builds a 1 mm-row torso loft from the clean-mask
outer grid, smooths the row extents with a 1 mm envelope above y 280 mm and an
8 mm envelope below y 270 mm, blends them between, caps the body at
`BODY_TOP = 290.8 mm` and insets the display mesh 1 mm. The front panel uses
the clean-mask grid vertices unchanged in x,y; its inner face is
`torso_front_z(x,y) + 0.8 mm` and its outer face `+ 2.3 mm`, giving real 1.5 mm
thickness and walled edges at every cut and contour.

Gap from the front panel inner face to the body surface over 105,962 panel
points (shortest distance to the torso section at the point's own height):

| Gap statistic | mm |
|---|---|
| min | 1.142 |
| median | 1.745 |
| max | 2.171 |

Points behind the body: **0**. Points at z <= 0: **0**. Minimum z: **0.8 mm**.
The maximum gap is under the 3 mm limit at every panel point.

### Back panel and straps

- Back panel `TorsoBackSurface` maps the full back layout onto the torso with
the same `GAP` inner offset, a 0.25 thickness scale, theta compressed 0.62
around pi and x clamped to `rx - 0.35`; it is built with `bay_ids=None`, so the
back keeps all 14 layout cells/openings and 14 rim beads (front layout cells 0,
beads 0; front sheet bays open 18/18).
- Straps: four solid bands over the shoulders, built with `gel_rope` as real
elliptical sections, thickness 2.0 mm and width 5.0 mm (left pair) / 4.0 mm
(right pair) across the shoulder, joined into the front panel outer face and
the back panel. `STRAP_GAP` max = 1.761 mm (test limit < 2.0), `STRAP_FLOAT`
max = 60.06 mm (old chord path floated, test requires > 20). The narrow
widths are what the clean mask's 8-10 mm shoulder tabs allow for two bands per
shoulder while staying inside the sheet silhouette.
- Bay 14 and bay 17 were fixed by area only through `bay_cut_grid` selecting
the top-overlapping cells for the rounded sheet area; centres were not moved:

| Bay | Sheet px | Hole px round 26 | Ratio round 26 | Hole px round 27 | Ratio round 27 | Centre mm | IoU |
|---|---|---|---|---|---|---|---|
| 14 | 1515 | 1163 | 0.768 | 1520 | **1.003** | 0.5 | 0.942 |
| 17 | 232 | 276 | 1.190 | 232 | **1.000** | 0.6 | 0.706 |

All bay ratios lie in 0.963-1.022, inside the 0.90-1.10 area rule, and no bay
is outside the centre tolerance.

### Triangle counts

| Part group | Triangles |
|---|---|
| Front panel (`V-01 front panel outline front/back/edge`) | 211,948 |
| Back panel (`V-02 back panel web*`) | 157,392 |
| Shoulder straps (four bands plus start/end fans) | 8,704 |
| Whole mesh with display form | 507,650 |

### Tests and strict statements restored

`test_vest_phase_b.py` passed **42 tests, OK**. The three changed tests now
carry strict statements:

- Front: `WEB_STATS["V-01 front panel"]["cells"] == 0`;
  `len(FRONT_BAY_CUTS) == openings`; `16 <= openings <= 19` (actual **18** open
  sheet bays).
- Back: `12 <= back petals <= 16` (actual **13**).
- Bead: `st["beads"] == cells` exactly for every panel (front **0 == 0**, back
  **14 == 14**).

### Views

All seven required pictures were rendered and opened before recording the
numbers above: `views/round27-01-front-ortho.png`, `round27-02-diff.png`,
`round27-03-side-ortho.png`, `round27-04-back-ortho.png`,
`round27-05-bay14-closeup.png`, `round27-06-bay17-closeup.png`,
`round27-07-side-body-hidden.png`. `models/vest-assembled.png` was re-rendered
from the final tree.

### What is still wrong / limits

- Outline margin is only 0.0001 above the 0.968 guard; the remaining red is
  concentrated on the right shoulder cap and a few drip tips.
- The two bands per shoulder are constrained by the sheet's narrow shoulder
  tabs to 5 mm left and 4 mm right; they are solid bands with 2 mm thickness,
  but read narrow from straight above/behind.
- Bay 17 matches area and centre exactly but shape IoU is 0.706 because the
  slit is only 232 px on the 2 px panel grid.
- The display body's grey shoulder crown is visible above the back panel from
  behind and at the top of the side view; the back panel is cropped below the
  shoulder as the sheet shows.

## Round 28 — solid anchored strap bands, separate drip capsules, back-panel gap

### Straps

Four solid gel bands remain, now one pair per shoulder with each band's ends
anchored to the measured outer-face top edges of the front and back panels
(`_panel_top_edge` reads the panel mesh's own top vertices). Each band is
2.0 mm thick, built with `gel_rope` and a fixed x width axis so its flat width
does not twist, and has a root collar at each panel edge. The clean mask's
shoulder tabs are narrow at the crossing: left tab 8.9 mm at y = 292 mm
(12.9 mm 2 mm lower), right tab about 7.5–8.9 mm; two 4.2 mm left bands with
0.3 mm gap and two 4.0 mm right bands fit inside the silhouette. The left pair
meets the back panel top edge at nearly the same height (265–266 mm), so both
bands read as a parallel pair.

| Band | Length mm | Width mm | Thickness mm | Front joint gap mm | Back joint gap mm | Max stand-off mm |
|---|---:|---:|---:|---:|---:|---:|
| A 1 (left front/outer) | 93.29 | 4.2 | 2.0 | 0.0 | 0.0 | 2.887 |
| A 2 (left inner) | 94.71 | 4.2 | 2.0 | 0.0 | 0.0 | 2.399 |
| B 1 (right inner) | 103.12 | 4.0 | 2.0 | 0.0 | 0.0 | 1.938 |
| B 2 (right outer) | 111.73 | 4.0 | 2.0 | 0.0 | 0.0 | 1.864 |

`STRAP_GAP` (test guard, max < 2 mm) now stores the panel joint gap and reads
0.0 for all four bands. `STRAP_FLOAT` (old chord float) reads 25.13 / 23.77 /
20.77 / 26.84 mm, max 26.84 > 20.

### Drips

The hem now carries twelve separate smooth hanging capsules, each restricted
to its own disjoint x span from `drip_table.find_drips` and clipped inside the
solid front panel lobe (0.90 mm clearance from bay edges). Each capsule has
its own rounded root bulb on the hem band and a tapered rounded tip. Below the
hem, touching pairs: **0** (`DRIP_TOUCH count = 0`).

| Drip | s (mm) | Width mm | Length mm |
|---:|---:|---:|---:|
| 1 | -151.6 | 15.4 | 41.0 |
| 2 | -122.1 | 20.0 | 101.9 |
| 3 | -93.6 | 13.0 | 44.9 |
| 4 | -71.2 | 9.9 | 62.9 |
| 5 | -67.7 | 11.5 | 62.9 |
| 6 | -14.2 | 13.9 | 43.4 |
| 7 | 12.7 | 20.0 | 40.5 |
| 8 | 30.7 | 6.5 | 2.0 |
| 9 | 59.2 | 16.9 | 74.9 |
| 10 | 91.6 | 20.0 | 109.4 |
| 11 | 111.6 | 6.1 | 77.9 |
| 12 | 120.6 | 8.5 | 82.0 |

### Back panel gap

Measured over the 33,966 unique inner-face points of
`V-02 back panel web back` with the same inset-1.0 mm body-surface rule as the
front: min **0.062 mm**, median **1.802 mm**, max **3.088 mm**, and **2**
points more than 3 mm from the body (both at the bottom cut edge, y ~38 mm).

### Guards (final tree)

- `test_vest_phase_b`: **42 tests, OK** (no test file edit; no assertion loosened).
- outline IoU **0.9706** (guard ≥ 0.968).
- web pattern IoU **0.9501** (guard ≥ 0.945).
- bays **18/18**; bay 14 area ratio **1.003**, centre **0.5 mm**; bay 17 area
  ratio **1.000**, centre **0.6 mm** (centres within 2 mm).
- front panel gap inner-to-body min/median/max **1.142 / 1.745 / 2.171 mm**
  (max ≤ 3 mm).
- mesh with display form: **515,578** triangles; `models/vest-assembled.png`
  re-rendered from the final tree.

### Views

Opened from the final tree before recording numbers: `round28-01-front-ortho.png`
(green filled mask, 623 x 824, 18 bays, 12 drip fingers), `round28-02-diff.png`
(mostly grey overlap with thin red/blue edge rims and small hem clusters),
`round28-03-back-ortho.png` (grey body with green 14-opening back panel, nodes,
two pairs of strap ends above the shoulder crown), `round28-04-side-ortho.png`
(grey torso, side webbing/buckles, green panels and thin strap profile at top),
`round28-05-side-body-hidden.png` (front/back shells with black hardware gap and
strap arch between their top edges), `round28-06-left-shoulder-back-closeup.png`
(two parallel green bands from back-panel top edge to front-panel top edge with
flared root pads at both joins), `round28-07-left-strap-side-closeup.png` (two
parallel solid bands crossing the grey shoulder from front top edge to back
top edge with root pads), `round28-08-left-shoulder-above-hidden-body.png`
(body-hidden top view: two parallel bands spanning front-panel to back-panel
edges, root collars visible, no body form mesh), `round28-09-hem-front-closeup.png`
(front hem at 3.1x zoom: twelve separate smooth capsules with own root bulbs,
no merged tangle or crossing strands).

## Round 29 — flat rectangular bands and back gap capped

### Bands

Widths stay 4.2 mm left and 4.0 mm right with 0.25 mm corner fillets (limit
0.3 mm), thickness 2.0 mm, flat face against the body, same centre paths,
lengths, root pads and 0.0 mm front/back joint gaps. The section is a
24-vertex rounded rectangle built by `_rounded_rect_ring`; no drips changed.

| Band | Length mm | Width min/median/max mm | Thickness mm | Width/thickness | Front gap mm | Back gap mm | Max stand-off mm |
|---|---:|---|---:|---:|---:|---:|---:|
| A 1 left outer | 93.29 | 4.20 / 4.20 / 4.20 | 2.00 | 2.10 | 0.0 | 0.0 | 2.887 |
| A 2 left inner | 94.71 | 4.20 / 4.20 / 4.20 | 2.00 | 2.10 | 0.0 | 0.0 | 2.399 |
| B 1 right inner | 103.12 | 4.00 / 4.00 / 4.00 | 2.00 | 2.00 | 0.0 | 0.0 | 1.938 |
| B 2 right outer | 111.73 | 4.00 / 4.00 / 4.00 | 2.00 | 2.00 | 0.0 | 0.0 | 1.864 |

Picture measurement of the left band in `round29-01-shoulder-top-flat.png`:
camera half-height 14 mm on a 900 px high image gives 0.031111 mm/px. At
rows 180, 450 and 720 the left band is 134 px across each time:
**4.169 / 4.169 / 4.169 mm**, against the mesh 4.20 mm (difference 0.031 mm,
inside the 0.3 mm limit). The second left band is also 134 px. The right pair
is 4.00 mm on the mesh and is not in this left-shoulder top view.

### Back gap pull

The same 33,966 unique `V-02 back panel web back` points are measured.
Only 2 points over the limit moved (by at most **0.095 mm**), and the largest
move over every vertex of every `V-02 back panel*` part is **0.095 mm**
(limit 0.5 mm). New gap: min **0.062 mm**, median **1.802 mm**, max
**2.993 mm**, points over 3 mm **0**.

### Guards and tests

- `test_vest_phase_b`: **45 tests, OK** (42 previous tests unchanged plus 3
  new tests for flat rectangular straps, zero drip contacts, and capped back
  gap / largest move; no assertion removed or loosened).
- Outline IoU **0.9706** (≥ 0.968).
- Web pattern IoU **0.9501** (≥ 0.945).
- Bays **18/18**; bay 14 ratio **1.003** centre **0.5 mm**; bay 17 ratio
  **1.000** centre **0.6 mm**.
- Front panel gap min/median/max **1.142 / 1.745 / 2.171 mm** (max ≤ 3 mm).
- Drip contacts below the hem **0**.
- Whole mesh with display form: **517,498** triangles.

### Pictures from the final tree (one-line proof each)

- `views/round29-01-shoulder-top-flat.png`: straight down on the left
  shoulder; two 4.2 mm flat top faces with straight parallel edges and crisp
  corners, 134 px = 4.169 mm at three rows, prove a flat strip, not a cord.
- `views/round29-02-band-meets-panel.png`: close back-left view of the two
  left band ends; broad flat face, square side edge and root pads meeting the
  back panel top edge prove the flat section is seated with 0.0 mm joint gap.
- `views/round29-03-back-bottom-edge.png`: lower back panel cut edge around
  y = 38 mm with the body behind proves the pulled region; caption numbers are
  gap 0.062 / 1.802 / 2.993 mm, over-3 count 0, largest panel move 0.095 mm.
- `views/round28-01-front-ortho.png` (updated): final 623 x 824 front gel mask
  with 18 open bays and 12 drip fingers proves the front silhouette is intact.
- `views/round28-02-diff.png` (updated): difference to the clean sheet mask is
  mostly grey overlap with thin red/blue rims, proving pattern IoU 0.9501.
- `views/round28-03-back-ortho.png` (updated): green back panel with 14
  openings and nodes on the grey body with both strap pairs at the shoulder
  top proves back fit and attachment.
- `views/round28-04-side-ortho.png` (updated): side view on the body shows the
  grey torso, side webbing/buckles, gel wrap and thin strap profile at the top.
- `views/round28-05-side-body-hidden.png` (updated): side view without the body
  shows separate front/back shells, hardware in the gap and the strap pair
  linking the panel top edges.
- `views/round28-09-hem-front-closeup.png` (updated): 3.1x front hem close-up
  shows twelve separate capsule drops with own roots and clear gaps, proving
  zero touching below the hem.

## Round 30 — separate root pads with a slot at each pair joint

Only the root pad half width changed. The pad x radius is 2.00 mm on the left
pair (pad width 4.0 mm against band width 4.2 mm) and 1.75 mm on the right
pair (pad width 3.5 mm against band width 4.0 mm). Both pairs leave a 0.5 mm
slot in x between the two pads. Band width, thickness, flat rectangular
section, centre path, length, root pad y/z radii and 0.0 mm joint gaps are
unchanged.

| Shoulder pair | Front clearance mm | Back clearance mm | Minimum clearance mm | Slot in x mm | Overlap volume mm3 |
|---|---:|---:|---:|---:|---:|
| Left (A) | 1.197 | 1.003 | **1.003** | 0.500 | **0.000** |
| Right (B) | 6.930 | 1.099 | **1.099** | 0.500 | **0.000** |

Clearance is the measured minimum surface-to-surface distance between the two
axis-aligned root pad ellipsoids at that joint; overlap volume is 0.000 mm3
because the pads are disjoint. Both pair clearances are above the 0.4 mm
target, and the slot between the two pad outlines is visible.

### Guards and tests

- `test_vest_phase_b`: **46 tests, OK** (45 previous tests unchanged plus 1
  new test for root pad clearance >= 0.4 mm and zero overlap; no assertion
  removed or loosened).
- Outline IoU **0.9706** (>= 0.968); pattern IoU **0.9501** (>= 0.945).
- Bays **18/18**; bay 14 ratio **1.003** centre **0.5 mm**; bay 17 ratio
  **1.000** centre **0.6 mm**.
- Front gap min/median/max **1.142 / 1.745 / 2.171 mm** (max <= 3 mm).
- Back gap over 33,966 points **0.062 / 1.802 / 2.993 mm**, points over 3 mm
  **0**; largest back-panel move stays **0.095 mm**.
- Drip contacts below the hem **0**.

### Pictures from the final tree (one line each)

- `views/round30-01-left-pair-joint.png`: close on the left pair back joint;
  two separate oval root pads with a clear slot and flat band ends prove the
  left pads no longer fuse (clearance 1.003 mm, overlap 0 mm3).
- `views/round30-02-right-pair-joint.png`: close on the right pair back joint;
  the two flat band ends and their separate root pads show the slot
  (clearance 1.099 mm, overlap 0 mm3).
- `views/round28-01-front-ortho.png` (updated): final 623 x 824 front gel mask
  with 18 open bays and 12 drip fingers proves the front guards hold.
- `views/round28-02-diff.png` (updated): difference to the clean sheet mask is
  mostly grey overlap with thin red/blue rims proves pattern IoU 0.9501.
- `views/round28-03-back-ortho.png` (updated): back panel with 14 openings,
  nodes and both strap pairs on the body proves back fit and attachment.
- `views/round28-04-side-ortho.png` (updated): side view on the body proves
  the garment still sits on the torso with webbing, buckles and gel wrap.
- `views/round28-09-hem-front-closeup.png` (updated): 3.1x hem close-up with
  twelve separate capsules and own roots proves zero drip contacts.

## Round 31 — two solid gel shoulder sheets replace the four strap bands

### Geometry

- `models/build_vest.py`: `build_shoulders` now builds two broad solid gel
  shoulder sheets (`shoulder_sheet`, left A and right B) instead of four
  4 mm bands and root pads. Old strap helpers stay in the file but are not
  called. Each sheet is one continuous outer + inner shell, 5.0 mm thick,
  closed boundary walls, holes cut through with rounded rim beads, and no
  separate strap, pad or tube part.
- Front edge of each sheet follows the smoothed front-panel top curve; back
  edge meets the back-panel top curve. Both joins report 0.000 mm gap.
- Front orthographic gel spans: left **67.8 mm** (`x -143.2 .. -75.4`) against
  reference gel **67.4 mm** (`x -143.6 .. -75.2`); right **57.6 mm**
  (`x 86.0 .. 143.6`) against reference **58.4 mm** (`x 86 .. 143.5`).
- Sheet arc widths front/mid/back: left **96.97 / 88.31 / 74.17 mm**;
  right **108.62 / 97.25 / 85.99 mm**. Centre-line front-to-back length:
  left **130.54 mm**, right **166.39 mm**. Reference front-to-back length
  cannot be read from the single front view; it is not directly measurable.
- Shoulder holes cut through: left **3** (13.6 x 32.1, 17.1 x 31.5,
  10.4 x 23.3 mm), right **2** (20.9 x 54.5, 8.0 x 25.8 mm). They are
  open through-holes in the mesh.
- Maximum sheet y above the smoothed shoulder ceiling after surface
  smoothing: left **1.751 mm**, right **1.577 mm**.
- `models/mask_outline.py`: the display form shoulder sections follow the
  mask row extents from y=236 to 280 (inset 9 mm), lower rows keep the torso
  profile, and the form shoulder is capped 4.5 mm below the shoulder top so
  it sits under the sheets. The form's top now reaches y=293.5 in the neck
  gap and stays narrow there, as the neck test requires.

### Guards and tests

- `test_vest_phase_b`: **46 tests, OK** (69.896 s). Four old strap tests were
  replaced by four round-31 solid-shoulder tests (two sheets present, 5 mm
  thickness and joins, 3+2 open holes with rims, measured projected widths);
  test count stayed 46. No assertion was deleted without replacement.
- Outline IoU **0.9695** (limit >= 0.968; round 30 baseline **0.9706**,
  lower by 0.0011).
- Web IoU **0.9467** (limit >= 0.945; round 30 baseline **0.9501**, lower by
  0.0034).
- Bays **18/18** open; back gap unchanged: 33,966 points, 0.062 / 1.802 /
  2.993 mm, over 3 mm **0**; largest back move 0.095 mm.
- Front gap inner-to-body **1.142 / 1.745 / 2.171 mm**; drip contacts below
  hem **0**.

### Pictures from the final tree (one caption each)

- `views/round31-front.png`: front view on the form; two solid gel shoulders
  cover both shoulder tops, each with open oval holes and no separate strap.
- `views/round31-back.png`: back view on the form; the sheets continue from
  the back-panel top edges with holes visible and a shallow back neckline.
- `views/round31-3q.png`: three-quarter view showing both shoulder sheets,
  holes, seams and buckles together; the side close-up still shows wavy gel
  highlights at the neckline corners.
- `views/round31-shoulder-left-top.png`: top-down left shoulder close-up;
  smooth cap surface with three oval through-holes and visible sheet thickness.
- `views/round31-shoulder-right-top.png`: top-down right shoulder close-up;
  two oval through-holes, front and back joins touching the panel edges.
- `views/round31-shoulder-left-above-hidden.png`: above-left shoulder sheet
  with the body hidden; the sheet is a continuous curved band with holes.
- `views/round31-shoulder-right-above-hidden.png`: above-right shoulder sheet
  with the body hidden; curved band, two holes and clean panel joins.
- `views/round31-top-all.png`: top view of the full vest; both shoulder sheets
  sit on the shoulder line with open holes and an open neck gap.
- `views/round31-ref-left.png`: reference photo crop of the left shoulder at
  mask scale (0.4994 mm/px), with the measured gel shoulder and holes.
- `views/round31-compare-left.png`: side-by-side reference left shoulder
  photo crop (left) and model front gel mask crop (right) at the same 2x scale.
- `views/round31-ref-right.png`: reference photo crop of the right shoulder
  at mask scale, with the sloping shoulder line and opening.
- `views/round31-compare-right.png`: side-by-side reference right shoulder
  photo crop (left) and model front gel mask crop (right) at the same 2x scale.
- `views/round31-front-ortho.png`: final 623 x 824 front orthographic gel mask;
  the shoulders are filled by the two sheets and 18 bays stay open.
- `views/round31-diff.png`: difference to the clean sheet mask; red/blue rims
  remain around the shoulders and lower contour.

### Remaining gaps against the reference photo

- The reference shoulder gel reads as a thick, smooth, rounded cast shoulder;
  the model sheets still show small waves/creases in oblique views and at
  the neckline corners, and the cut hole edges are visibly stair-stepped at
  close range.
- Hole proportions differ: the model holes are narrower and the large right
  hole is much longer (54.5 mm) than the reference bay (about 29 mm).
- The model front-to-back sheet length (130.5 / 166.4 mm) is a construction
  measurement; the reference front-to-back length was not directly readable.
- Front silhouette and web IoU are above the guard limits but below the
  round-30 baseline by 0.0011 and 0.0034.
- The sheet rises up to about 1.7 mm above the smoothed ceiling in places.


## Round 32: clean cast shoulder sheets (local only, not pushed)

- `models/build_vest.py`: shoulder top surfaces stay on the clipped O-grid, but
  outer walls/fillets now follow the O-grid perimeter and each hole wall
  follows an exact ellipse in (u, q). Hole boundary vertices snap to the
  ellipses; the outer top edge sits on the perimeter curve. Wall 5.0 mm,
  fillet 0.4 mm, hole rim bead radius 1.5 mm.
- Right large hole `rv` changed from 0.130 to 0.069. Measured hole lengths:
  left **32.1 / 31.5 / 23.3 mm** (widths 13.6 / 17.1 / 10.4); right
  **30.6 mm** (width 20.9) and 25.8 mm (width 8.0).
- Sheet soft ceiling clamp: **0 points above ceiling + 0.2 mm**; worst
  0.200 mm left and right (round 31: 1.751 / 1.577 mm).
- Sheet widths front/mid/back: left **96.97 / 88.63 / 74.17 mm**, length
  130.60 mm; right **108.62 / 97.92 / 85.99 mm**, length 166.57 mm.
  Front projected spans left **67.5 mm**, right **57.3 mm**; joins 0.000 mm.
- `models/mask_outline.py`: display-form shoulder cap lowered (mask top -14 mm;
  shoulder profile inset 13 mm) so the form stays under the lowered sheet.
  No panel trim is kept.
- `models/test_vest_phase_b.py`: ceiling limit tightened to 0.2 mm with zero
  violations, and right large hole length asserted 26..32 mm. Test count 46.

### Guards and tests

- `test_vest_phase_b`: **46 tests, OK**.
- Outline IoU **0.9519** (limit >= 0.968; round 31 **0.9695**) — **moved down, fails limit**.
- Web IoU **0.9104** (limit >= 0.945; round 31 **0.9467**) — **moved down, fails limit**.
- Bays **18/18** open; back gap unchanged 33,966 points, 0.062 / 1.802 /
  2.993 mm, over 3 mm **0**; largest back move 0.095 mm.
- Front gap inner-to-body 1.142 / 1.745 / 2.171 mm; drip contacts below hem 0.

### Pictures (one caption each)

- `views/round32-front.png`: front view on the form; both shoulder sheets sit
  lower on the ceiling with the shortened right large hole.
- `views/round32-back.png`: back view on the form; shoulder sheets join the
  back panel and show the open holes.
- `views/round32-3q.png`: three-quarter view showing both shoulder sheets,
  holes and lower ceiling seating together.
- `views/round32-shoulder-left-top.png`: top-down left shoulder close-up; three
  oval holes with smooth rim beads and the lowered sheet edge.
- `views/round32-shoulder-right-top.png`: top-down right shoulder close-up; two
  oval holes with the shortened large hole and smooth rim beads.
- `views/round32-shoulder-left-above-hidden.png`: above-left product-only view
  with the body hidden; the sheet top and hole curves are visible.
- `views/round32-shoulder-right-above-hidden.png`: above-right product-only
  view with the body hidden; shortened large hole and rim beads.
- `views/round32-hole-rim.png`: close-up of one hole rim showing the 1.5 mm
  rounded bead on the outer face.
- `views/round32-ref-left.png`: reference left shoulder crop copied at mask
  scale for the compare.
- `views/round32-compare-left.png`: reference left shoulder crop (left) beside
  the model front-ortho shoulder crop (right), matched in height.
- `views/round32-ref-right.png`: reference right shoulder crop copied at mask
  scale for the compare.
- `views/round32-compare-right.png`: reference right shoulder crop (left)
  beside the model front-ortho shoulder crop (right), matched in height.
- `views/round32-front-ortho.png`: front orthographic gel mask of the final
  tree; shows the remaining ragged top-edge notches at the shoulder sheets.
- `views/round32-diff.png`: difference to the clean sheet mask; red/blue rims
  are larger at the shoulder tops than round 31.

### Remaining gaps

- The shoulder rim is cleaner where the smooth curves are used, but the
  orthographic gel mask still shows ragged notches along the shoulder top
  edges, and silhouette/web IoU dropped below their limits. The front panel
  top and hole clipping still interact at the sheet edge.
- The right neck-corner spike is removed in the front compare, but the right
  top close-up still shows small teeth along the back/neck edge.
- Compare pictures use a matched-height crop, not an exact 2x same-scale crop.
