# H1.59 Phase 5A — the vest pipeline, honestly

Documentation waits. This phase traces the export, diagnoses the model as it
is, proves the cut, and writes the rebuild plan.

---

## A. Trace the export

### The command that writes `vest.glb`

`docs/missions/h1-58/models/export_glb.py`:

```
24  def main():
...
27      v = build_vest.build().build()
28      write_glb(p, os.path.join(HERE, "pendant.glb"), "lelu-eeg-pendant")
29      write_glb(v, os.path.join(HERE, "vest.glb"), "lelu-slime-vest")
```

The command is `python3 export_glb.py` run in `docs/missions/h1-58/models/`.
It builds the model in memory from `build_vest.py` (`build()` at line 2680,
`build_evidence.py` lines 110–113 write the same file) and calls the glTF writer
`lelu_geometry.write_glb` (line 371). Nothing else writes `vest.glb`.

### When it ran, and whether the round 33 edits are in the file

**No. They are not.**

| Commit | Date (UTC) | `vest.glb` blob | Size |
| --- | --- | --- | --- |
| `79313044` H1.58 phase B: refresh the part manifest from the final vest build | 2026-12-13 23:29:36 | `5dcfca21…` | 11,138,488 B |
| `b33b175c` H1.58 phase B items 4–6 | 2026-12-13 23:29:24 | `5dcfca21…` | 11,138,488 B |
| `581db6eb` round 31 | 2026-12-15 16:38:33 | `5dcfca21…` | 11,138,488 B |
| `a79b5da3` round 32 | 2026-12-15 17:37:06 | `5dcfca21…` | 11,138,488 B |
| `d92ec0c6` round 33 | 2026-12-15 18:10:00 | `5dcfca21…` | 11,138,488 B |

The file was last written by `export_glb.py` at commit `79313044`
(2026-12-13 23:29:36 UTC). Its own MANIFEST at that commit says
`generated_utc 20261213T232744Z`, vest **140,918 triangles, 388,780 vertices,
147 parts**, first part `V-01 front panel web thin` — an exact match to the
shipped file. There are **41 commits** from `79313044` to round 33
`d92ec0c6`; every one of them changed the builder or the mask script, and none
of them committed a new `vest.glb` or a new MANIFEST. `export_glb.py` was not
run again, and no test or guard checks that the exported file matches the
builder — that is the silent failure.

Two more facts found while tracing:

1. **The working tree of this mission is round 32 code, not round 33.**
   `HEAD:docs/missions/h1-58/models/build_vest.py` is blob `5f5d4592`, which is
   `a79b5da3` (round 32). Round 33 (`d92ec0c6`, blob `e90d3190`) is only on
   `origin/vest-round33` and is not an ancestor of this branch. The models
   directory has to be taken from `d92ec0c6` to build round 33.
2. **The shipped GLB carries the old straps.** Its 147 glTF meshes include
   `V-01/V-02 shoulder strap A`, `… strap A_in`, `… strap A_r0…r3`,
   `… strap A Y arm L/R`, and the same for B. That is why Heru still sees
   straps: the round 31 shoulder sheets are not in the file.

### Round 33 build in memory against the shipped GLB

The round 33 tree was extracted with `git archive d92ec0c6
docs/missions/h1-58/models docs/missions/h1-58/reference`, built in memory
with `.lelu-engineering/shared/venv/bin/python` (13.0 s), and written to
`models/vest-r33-build.glb` for comparison only.

| | Shipped `vest.glb` | Round 33 build (in memory) |
| --- | --- | --- |
| Triangles | 140,918 | **523,626** |
| Vertices | 388,780 | **1,161,424** |
| Parts | 147 glTF meshes, 148 nodes | **263** |
| Size x × y × z | 408.435 × 341.838 × 227.154 mm | **335.167 × 412.000 × 194.164 mm** |
| Bounds min | (−204.22, −66.00, −110.38) | (−160.06, −118.50, −98.57) |
| Bounds max | (204.22, 275.84, 116.77) | (175.11, 293.50, 95.59) |
| Shoulder parts | `shoulder strap A/B` bands | `shoulder outer / inner / walls` + hole rims (3 + 2) |
| Watertight | false | **false** |
| Components | 125,766 | **326,142** |
| Boundary edges | 385,110 | **1,146,938** |
| Non-manifold edges | 0 | 0 |
| Volume | 1,829,555.4 mm³ | 435,992.2 mm³ |
| Surface area | — | 470,500.0 mm² |

Comparison of the two (exact point-to-surface, 1000 samples each):

| Measure | Value |
| --- | --- |
| Hausdorff shipped → round 33, max / p95 / mean | 71.156 / 53.574 / 22.229 mm |
| Hausdorff round 33 → shipped, max / p95 / mean | 92.289 / 43.662 / 16.990 mm |
| Symmetric Hausdorff | **92.289 mm** |
| Volume delta | −1,393,563.2 mm³ (−76.17 %) |
| Components | 125,766 vs 326,142 |

So the file that was scored for three rounds is not just older: it is a
different garment (wide and short, 408 × 342) while the round 33 builder makes
a tall one (335 × 412), and both are triangle soups. Evidence:
`evidence/phase-5a/diagnosis.json`.

---

## B. The model as it is

All numbers below are the shipped `vest.glb` (sha256 `705455e2…`).

### Views at 1.0 mm/px plus one three-quarter

`render/mesh_png` is called directly so each view is at a stated scale with a
caption. The pictures are opened and described in the list at the end.

### Teeth detector on the shipped model (1.0 mm/px, cubic fit)

| Edge | View / boundary | Span | Columns | Max deviation | RMS | Reversals | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Left shoulder | front / top | 0.14–0.32 | 76 | **5.761 mm** | 2.489 | 6 | FAIL |
| Right shoulder | front / top | 0.70–0.86 | 68 | **5.738 mm** | 2.613 | 5 | FAIL |
| Neckline front | front / top | 0.35–0.65 | 127 | **4.447 mm** | 1.710 | **29** | FAIL |
| Chest edge from above | top / top | 0.05–0.95 | 377 | **8.118 mm** | 2.621 | **157** | FAIL |
| Back edge from above | top / bottom | 0.05–0.95 | 377 | **6.837 mm** | 3.312 | **165** | FAIL |
| Left shoulder, back | back / top | 0.14–0.32 | 76 | 5.761 mm | 2.489 | 6 | FAIL |
| Right shoulder, back | back / top | 0.70–0.86 | 68 | 5.768 mm | 2.631 | 4 | FAIL |
| Neckline back | back / top | 0.35–0.65 | 127 | 4.447 mm | 1.710 | 29 | FAIL |

### Mesh health and components

`mesh inspect`: watertight false, component count **125,766**, boundary edges
**385,110**, non-manifold edges 0, manifold false, volume 1,829,555.4 mm³,
is_volume false.

`mesh components` (new op: connects faces through shared vertices, colours each
piece, counts them):

| Measure | Value |
| --- | --- |
| Components | 125,766 |
| Triangles | 140,918 |
| Largest component | 810 triangles (**0.57 %** of the mesh) |
| Median component | 1 triangle |
| Single-triangle components | **120,360** (95.6 %) |
| Components with < 10 triangles | 125,722 (99.96 %) |

### Verdict

**It is not one solid piece of gel with holes. It is 125,766 separate pieces
that only touch in space.** 120,360 of them are one triangle each; the largest
piece holds 810 of 140,918 triangles. There is no closed volume anywhere, and
385,110 edges are open. The gel panels are an unmerged triangle lattice: every
quad is its own island, so the model cannot be cut, repaired, printed or
measured as a solid. The colour picture (`components-front.png`) shows the
body as confetti and a handful of flat-coloured hardware parts (the orange
strap rail, green bars, magenta side band, node pucks).

The round 33 build is no better in this respect: 326,142 components and
1,146,938 open edges. Changing the export is necessary, but not enough — the
builder itself emits a soup.

---

## C. Proof of the cut

`engineering/proofs/cut_proof.py`, run with the venv Python. All booleans are
`manifold3d` (engine `manifold`).

- **Panel**: flat plate 120 × 3 × 70 mm.
- **One smooth curve**: z = 18 − 0.0018·x², x from −60 to +60 mm.
- **Cutter**: the solid above the curve, extruded across the panel thickness;
  watertight true, 2,248 triangles.
- **Cut**: panel MINUS cutter.
- **Sheet**: a 5 mm thick, 20 mm wide curved strip following the same curve,
  overlapping the cut face by 0.4 mm, 80 mm long.
- **Weld**: cut panel UNION sheet.

| Check | Limit | Measured | Result |
| --- | --- | --- | --- |
| Cut panel watertight | true | **true** | pass |
| Cut panel components | 1 | **1** | pass |
| Welded solid watertight | true | **true** | pass |
| Welded solid components | 1 | **1** | pass |
| Teeth detector on the cut panel, 4,616 columns at 0.025 mm/px | deviation < 0.15 mm, 0 reversals | **0.0127 mm** max, 0.0072 RMS, **0 reversals** | pass |
| Cut edge follows the curve | ≤ 0.05 mm | **0.000 mm** max over 962 cut-face vertices | pass |
| Welded volume | — | 26,846.393 mm³, 4,504 triangles | — |

At 0.1 mm/px the same cut measured 0.0517 mm and one reversal: a pixel step of
0.1 mm is larger than the detector's 0.0375 mm significance, so the detector
saw the pixel staircase, not the curve. At 0.025 mm/px the step is below the
significance and the result is clean. Rule for the rebuild: measure edge
quality at 0.025 mm/px or finer.

**The proof passed.** A panel can be cut along one smooth curve with a closed
boolean and welded to a sheet into one watertight solid, and the teeth detector
confirms the cut edge is smooth. The full record is
`evidence/phase-5a/cut-proof.json`; the STLs are in the `h1-59-cut-proof`
project (`exports/panel-cut.stl`, `shoulder-sheet.stl`,
`panel-sheet-welded.stl`).

---

## D. Rebuild plan (for approval, not done)

### What the real vest must become

One closed solid of gel, 5 mm thick where the sheet wraps and 3.5 mm skin with
1.6 mm ribs (D5-2) elsewhere; shoulders continuous with chest and back; every
bay and shoulder opening a true through-hole; a 1.5 mm bead on outer edges and
hole rims; a smooth outer boundary.

### Decision needed before any code: the outline scale

The clean mask is 624 × 825 px and maps onto a 412 mm tall garment at
0.4994 mm/px, which gives a **311.6 mm wide** outline — the round 33 builder
(`H_TOTAL = 412.0`, `mask_outline.py` line 27 and `scale = H_TOTAL / MASK_H`,
line 248). The reference reading gives the sheet scale **0.7651 mm/px**, which
would make the same mask 477 × 631 mm. The chest row `d-v-101` (980 mm
circumference, ellipse 404.6 × 202.3 mm) is a third answer: about 405 mm wide.
The shipped file is 408 wide and 342 tall, close to the chest row but with a
different aspect from the mask.

These three cannot all be right. **Proposed target: the mask outline at the
412 mm height (311.6 mm wide), because the clean mask is the shape authority
for every round since 19 — and then correct the 330 mm body row and the 980 mm
circumference row in the record to match, or choose the 405 mm width and
re-scale the mask.** This must be chosen by Heru before step 1.

### Steps

| # | Step | Must hit | Replaces |
| --- | --- | --- | --- |
| 1 | **Outline**: take the clean-mask contour at the chosen mm/px, fit one closed smooth spline (no pixel stairs) | silhouette IoU vs clean mask ≥ **0.985** front and back; every outer edge teeth ≤ **0.15 mm** and **0 reversals** at 0.025 mm/px | `mask_outline.outer_contour` polygon of 310 straight segments (`mask_outline.py` ~line 135–250) |
| 2 | **One gel solid**: outer surface lofted from the torso section, inner surface offset **3.5 mm**, side walls swept round the outline; B-rep solid in `build123d` (OCCT) or closed meshes fused with manifold | watertight **true**, components **1**, boundary edges **0**, non-manifold edges **0**, zero-area triangles **0** | the patch lattice in `mask_outline.front_outline_panel` (line 637) and `vest_web` web quads |
| 3 | **Through-holes**: 18 front bays, 14 back openings, 3 left + 2 right shoulder holes cut with closed prism cutters (`difference`, one boolean per hole, proven by the cut proof) | every hole is a through-hole (0 boundary loops below `min_hole_mm`); bay areas within **5 %** of `reference/lelu-vest-voids.json`; still watertight, 1 component | `vest_web.py` seeded openings and `bay_ids` cuts |
| 4 | **Shoulders**: one surface from the chest edge over the shoulder to the back edge, unioned with the chest and back solids with **0.4 mm** overlap (proven above) | watertight **true**, **1** component after each union; shoulder edge teeth ≤ **0.15 mm**, **0 reversals**; hull ≤ 0.2 mm above the shoulder ceiling | `shoulder_sheet()` in `build_vest.py` (line ~1780–2000) and the dead strap-band helpers above it |
| 5 | **1.5 mm bead and walls**: fillet all outer edges and hole rims **R 1.5 mm** in OCCT before tessellation; skin 3.5 mm, ribs 1.6 mm | `thin_wall_mm` ≥ **1.5 mm** everywhere (ray check); bead radius 1.5 ± 0.05 mm; no self-intersection | `sheet_edge`/rim walls and the 0.25 mm binder band |
| 6 | **Hardware stays separate**: nodes, closures, module, straps if kept as webbing are their own closed solids placed with **≥ 0.4 mm** clearance (or fused deliberately), never part of the gel solid | each hardware part watertight, own volume; clearances ≥ 0.4 mm; gel solid unchanged | the per-part `mesh.parts` list (263 parts) as one file |
| 7 | **Export gate**: `export_glb.py` runs `mesh defects`, `mesh ragged_edge` (every boundary at 0.025 mm/px), `mesh silhouette` against the mask and `mesh compare` against round 33 before writing `vest.glb`; it refuses to write on any FAIL, and writes the state hash into `MANIFEST.json` | export only on PASS; **refuses** on FAIL; the committed `vest.glb` blob must equal a fresh in-memory build (test asserts it) | `export_glb.py` (no check today, lines 24–29) and `build_evidence.py` (lines 110–113) |
| 8 | **Acceptance run**: the whole stand-in on the vest | watertight true; 1 component; boundary edges 0; self-intersections 0; zero-area 0; volume 0.9–1.8 × 10⁶ mm³ (skin 470,500 mm² × 3.5 mm ≈ 1.65 × 10⁶); drift vs the round 33 outer surface ≤ **0.3 mm** at p95; Hausdorff 95th ≤ 1.0 mm; all edge teeth ≤ 0.15 mm and 0 reversals | `views/` re-shot and `INDEX.md` updated |

### Code deleted

- `docs/missions/h1-58/models/mask_outline.py`: `front_outline_panel`
  (quad-grid panel), the panel point cloud and the 1.5 mm thickness sweep.
- `docs/missions/h1-58/models/build_vest.py`: `shoulder_sheet`, the old strap
  band helpers that are already uncalled, the drip-capsule assembly
  (`DRIPS_FRONT`/`DRIPS_BACK` capsules) and `build_shoulders` as a parts
  builder; the `build()` function (line 2680) is rewritten to call the solid
  builder.
- `docs/missions/h1-58/models/vest_web.py`: the opening sampler that drives the
  patch lattice (its data — the 18 + 14 voids — stays as a JSON input).
- `docs/missions/h1-58/models/lelu_geometry.py`: `write_glb`'s per-part split
  into 147+ glTF meshes with duplicated vertices; replaced by one closed mesh
  per solid, plus materials.

### What stays

`lelu_render.py` (renders read the builder directly), `mask_outline.py`'s clean
mask reading and contour extraction (as the shape authority),
`reference/lelu-vest-voids.json`, `reference/lelu-vest-net.json`, and all of
`engineering/` (tools, observation, rollback).

---

## Pictures opened (Phase 5A), one sentence each

| Picture | One sentence |
| --- | --- |
| `evidence/phase-5a/diag-front.png` | Front view at 1.0 mm/px (501 × 434 px), caption 140918 tris, 408.44 × 341.84 × 227.15 mm: a wide, short grey shell with two round strap arcs over the shoulders, big holes, node disks and a lobed hem. |
| `evidence/phase-5a/diag-back.png` | Back view: the same wide shell with a vertical band at the top centre, round holes and fittings down the back. |
| `evidence/phase-5a/diag-right.png` | Right side view: a deep bowl-shaped slice with large openings and hardware strips on the seam, the top edge dipping to a V at the neck. |
| `evidence/phase-5a/diag-top.png` | Top view: a clean 404 × 202 mm ellipse ring with two straight bars crossing the neck opening (the straps) and seam bands at the sides. |
| `evidence/phase-5a/diag-3q.png` | Three-quarter view (az 30, el 15): the short barrel with the two strap arcs curling over each shoulder, tubes crossing the front and a large cut through the top. |
| `evidence/phase-5a/components-front.png` | "components front 125766 pieces, 140918 tris": the whole shell is fine rainbow confetti (single triangles) with a few solid-coloured bars and pucks — only the hardware is coherent. |
| `evidence/phase-5a/components-3q.png` | Three-quarter components view: confetti body, an orange strap rail, green bands, a magenta side strip and a green puck standing out as whole pieces. |
| `evidence/phase-5a/edge-shoulder-left.png` | Shipped vest left shoulder: grey front silhouette with a short green fit and a red circle at the deviation point; the top edge is lumpy. |
| `evidence/phase-5a/edge-shoulder-right.png` | Right shoulder: green fit on the top-right edge with a red circle at the peak and visible teeth along the shoulder line. |
| `evidence/phase-5a/edge-neckline-front.png` | Front neckline: green cubic along the scooped top edge, red circle at the left end where the edge steps. |
| `evidence/phase-5a/edge-chest-top.png` | Top view, upper (chest) rim: green fit across the ellipse with a red circle on the right end; the inner rim is speckled and ragged. |
| `evidence/phase-5a/edge-back-top.png` | Top view, lower (back) rim: green fit along the bottom of the ellipse with a red circle at the left end; the rim is jagged. |
| `evidence/phase-5a/proof-cut-panel-front.png` | Cut panel alone, 120 × 3 × 53 mm, 1928 tris at 0.5 mm/px: a grey plate with one smooth arched top edge and a flat bottom. |
| `evidence/phase-5a/proof-welded-front.png` | Panel + sheet after the union, 4504 tris, 120 × 20 × 58 mm: the plate with a raised 80 mm wide block standing on the curved cut edge. |
| `evidence/phase-5a/proof-welded-3q.png` | The same welded solid from az 30 / el 15: the raised sheet reads as a clean curved cap on the plate, one continuous surface. |
| `evidence/phase-5a/proof-cut-panel-edge.png` | Teeth detector on the cut panel at 0.025 mm/px (4616 columns): the green fitted curve lies exactly on the grey edge, no red circle — deviation 0.0127 mm, 0 reversals. |
