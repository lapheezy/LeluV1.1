# H1.59 Phase 4 — continuous observation

Every operation looks at what it produced, compares it with what was required,
says if it is wrong, and can undo it.

---

## A. Finish the eyes

`pypdfium2 5.15.2`, `svglib 2.5.0` and their dependencies (`lxml 6.2.1`,
`cssselect2 0.10.1`, `tinycss2 1.5.1`, `webencodings 0.6.1`) are installed in the
pinned runtime and appended with hashes to
`engineering/runtime/requirements-engineering.txt`. `rtree 1.4.1` was added in
part D for exact point-to-surface distance. Every pin was checked with
`pip install --dry-run --require-hashes`.

`render_worker.py` now has `pdf_png` and `svg_png` beside `dxf_png` and
`mesh_png`. Both rasterise at a stated mm/px and carry a caption.

The Phase 2 PDF and SVG were opened.

| Picture | What I saw |
| --- | --- |
| `evidence/phase-3/bracket-pdf.png` (new copy in `evidence/phase-4/` not needed) | Clean drawing: black outline, circle, red dimensions 60.00 / 20.00 / 30.00 / Ø16.00 and title text, nothing overlapping. |
| `evidence/phase-3/bracket-svg.png` (first render) | **Broken:** svglib rendered every label at a giant size because the SVG said `font-size="3.5mm"`, so the text overlapped into unreadable black blocks. |

That was a real defect in the Phase 2 SVG, found by looking. `draw_worker.py`
`_write_svg` now writes font sizes in user units (the drawing unit is 1 mm), not
with a `mm` suffix. I regenerated the SVG and re-rendered it: the SVG now reads
"60.00 mm", "20.00 mm", "30.00 mm", "HOLE DIA 16.00 mm", "UNITS mm SCALE 1:1"
without overlap.

---

## B. Operation-level observation

`engineering/service/observe.py`. Every `cad`, `mesh`, `draw` and `render` call
through `workspace.call` writes `validation/<op-id>/validation.json` with:

- `input_hashes`: sha256 of the sorted params and of every input file that exists;
- `tool` and `tool_version` from the worker response;
- `numbers`: every scalar number or flag in the result (two levels deep);
- `pictures`: two auto renders of the produced mesh (`front.png`, `3q.png` at an
  auto mm/px from the bounding box), the produced image for a render, the drawing
  raster for a drawing, `diff-vs-previous.png` against the previous front view
  (pixel diff heat map + changed-pixel count);
- `checks`: `operation_ok`, `output_exists` per output file, every worker-declared
  boolean check, the mesh health checks (`watertight`, `manifold`,
  `single_component`, `no_boundary_edges`), and every constraint in
  `<project>/constraints/constraints.json`;
- `verdict`: **FAIL** if any check is false; else **UNKNOWN** if any check could
  not be measured (each such check carries its `reason`); else **PASS**.

The verdict and the reasons are returned in the call result under
`_observation`. A check that cannot be measured (for example self-intersection
above the 2000-face cap) is `null`, never `true`.

There is no silent pass: a call with no picture for a mesh, or a missing output
file, gets UNKNOWN or FAIL.

---

## C. Automatic rendering on every edit

`workspace.call` runs observation inside the project lock after the worker, so
any write that changes the model renders `front` and `3q` with no extra command.
Cost measured on the vest (140,918 triangles, 408 × 342 × 227 mm, software
rasteriser, 4 vCPU, no GPU):

| Item | Measured |
| --- | --- |
| Auto renders `front` + `3q` at 0.9725 mm/px, 512×444 and 474×477 px | **21.9 s** |
| Whole `mesh inspect` call including the two renders and the record | 25.5 s |

It is affordable for a check that runs after an edit, not for an interactive
preview. For the vest a cheaper path is to render fewer pixels (`mm_per_px`
2–4) or only on demand.

---

## D. Geometric comparison on the vest

`mesh_compare` (`mesh compare`) samples both surfaces (4000 points each,
fixed seed) and measures the exact distance from every point to the other
**surface** (`trimesh.proximity.closest_point`, rtree index), both ways, plus
volume, volume against bounding box, and component count. A first version
compared point sets to point sets and reported a false 12.3 mm between two
identical files; replaced by the exact measure, identical files give 9.1e-11 mm.

`silhouette_compare` (`mesh silhouette`) rasterises both meshes orthographically
in one shared frame at a stated mm/px for front, right and top, and reports IoU,
difference area in mm², and a diff PNG (grey = agree, red = A only, blue = B
only).

### Round 33 against round 31

Round 31 is commit `581db6eb`; round 33 is `d92ec0c6`. Both ship the **same**
`docs/missions/h1-58/models/vest.glb`: blob `5dcfca2160b4b10844c377c87ae16b58bd515c8b`,
sha256 `705455e2ce2c009cb5a8f4eac917875d24dff62fc3d71433d9f293dfa13a2169`.
The model file did not change between those rounds; the scripts and view images
did.

| Measure | Round 33 vs round 31 |
| --- | --- |
| Hausdorff A→B, max / p95 | 0.0 / 0.0 mm |
| Hausdorff B→A, max / p95 | 0.0 / 0.0 mm |
| Volume delta | 0.0 mm³ (1,829,555.4 mm³ both) |
| Volume / bounding-box volume | 0.0577 both |
| Components | 125,766 both |
| Front IoU / difference at 1.0 mm/px | 1.0 / 0.0 mm² |
| Right IoU / difference | 1.0 / 0.0 mm² |
| Top IoU / difference | 1.0 / 0.0 mm² |

The tools do discriminate: a 20 mm cube against the same cube moved 2 mm gives
Hausdorff 2.00 mm, volume delta 0, front IoU < 1 with equal `only_a` and
`only_b` areas (test `test_compare_and_silhouette_measure_a_real_shift`). A 3 mm
move gives Hausdorff 3.00 mm in the revision diff test.

`revision_diff` (`mesh revision_diff`) compares the mesh file of any two
checkpoint revisions (`revision_a`, `revision_b`), materialising the two blobs
from `checkpoints/blobs/` and running both comparisons; it reports
`identical_bytes` too.

---

## E. Defect detection

`mesh defects` (`op_defects`) checks, each with name, measured value, limit, ok /
null and (when unmeasured) a reason:

| Check | Vest round 33 | Limit | Verdict |
| --- | --- | --- | --- |
| watertight | false | true | FAIL |
| boundary_edges | 385,110 | 0 | FAIL |
| nonmanifold_edges | 0 | 0 | pass |
| components | 125,766 | 1 | FAIL |
| zero_area_triangles | 54 | 0 | FAIL |
| self_intersections | unmeasured — 140,918 faces, cap 2000 | 0 | UNKNOWN |
| thin_wall_mm | unmeasured — cap 50,000 faces | ≥ 0.5 | UNKNOWN |
| small_feature_mm | 0.0 | ≥ 0.5 | FAIL |
| holes_below_min_mm | 262 | 0 | FAIL |

Verdict FAIL. The picture `evidence/phase-4/vest-defects.png` shows the front
silhouette with every sampled boundary edge in red.

### Teeth and ragged edges

`mesh ragged_edge` takes a view and a named boundary (`top`, `bottom`, `left`,
`right`), extracts the outermost silhouette coordinate per pixel column (or row)
across a span, fits a degree-3 polynomial, and reports the largest perpendicular
deviation from the fit and the number of sign reversals of the residual series
(a crossing counts only when the residual moves more than 0.15 mm).

| Mesh | Span | Columns | Max deviation | RMS | Reversals | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| Vest round 33, front, top (shoulder) | 0.05–0.35 | 126 | **5.819 mm** | 2.321 mm | **42** | FAIL |
| Smooth test cylinder (r 30, h 80, 96 sides), front, top | 0.15–0.85 | 90 | **0.0 mm** | 0.0 mm | **0** | PASS |

The detector flags the round 33 shoulder as ragged and reports zero on the
smooth cylinder. Limits: ≥ 1.0 mm deviation or > 3 reversals fails.

### Tests that fail when they should

`engineering/tests/test_observe.py` (14 tests) builds each defect on purpose:
open shell, two components, non-manifold fin, zero-area triangle, 0.2 mm plate
against a 1.0 mm wall limit, a plate with a 2 mm hole against a 3 mm limit, a
teeth plate against the teeth detector, a clean cube that must PASS, a sphere
above the self-intersection cap that must be UNKNOWN, plus compare, silhouette,
revision_diff, observation record, report, rollback and unknown-verdict tests.

---

## F. The vest is not watertight — repair path

`mesh repair` tries `manifold3d` cleaning first, then a voxel remesh at a stated
pitch, then measures the drift against the original with the same exact
point-to-surface measure.

| Step | Result |
| --- | --- |
| manifold3d cleaning | refused: `ManifoldError: Not manifold` |
| voxel remesh at 4.0 mm | 43,154 voxels, 85,420 triangles, 3 components, not watertight, 3.78 s |
| bounding-box drift | x 3.782 mm, y 4.161 mm, z 3.228 mm |
| Hausdorff drift | **9.537 mm** max, 6.153 mm p95 |
| Volume | 1,829,555 → 5,030,976 mm³ (+175 %) |

Drift is above the 0.3 mm limit, so repair **stopped and did not ship**; the
candidate is kept only as `observations/vest-repair-4mm-candidate.stl` for
inspection. The vest is an open, fragmented shell (gaps in the surface), so a
solid remesh fills through the gaps and moves the surface by millimetres, not
tenths. No package under 0.3 mm was produced.

---

## G. Correction and rollback

Every revision is a checkpoint: the first observation of a changed state creates
`checkpoints/rev-NNN.json` and copies each file into the content-addressed
`checkpoints/blobs/<sha256>`. `lelu-eng rollback --project <id> [--to <rev>]`
restores the last PASS revision (or the named one), removes files that were not
in that revision, writes `validation/rollback-<stamp>/rollback.json` with the
reason, the target hash, the before and after hashes, and before/after front
pictures, and regenerates the report.

Proof on project `h1-59-rollback`:

| Step | State hash |
| --- | --- |
| rev-1: clean bracket (`mesh inspect`, PASS) | `30ffad27c82e00198935a7ce56367f580d1afca352d6d9537c1ae8b4616ef677` |
| broken edit: 40 faces removed from the bracket, `mesh inspect` → FAIL (`mesh.watertight`, `mesh.no_boundary_edges`), rev-2 | `67e10219479229ba16122462d8fe10c1693ccbd0bf85efc95db398c8f5a7f04e` |
| `lelu-eng rollback --project h1-59-rollback` | after hash `30ffad27c82e00198935a7ce56367f580d1afca352d6d9537c1ae8b4616ef677` = rev-1 |

`broken.stl` was removed, `bracket.stl` restored, and a fresh `state_hash()`
after the rollback gives the same `30ffad27…`. Record:
`evidence/phase-4/rollback.json`.

---

## H. Continuous report

`validation/report.md` is regenerated after every observed operation and after
every rollback from `validation/*/validation.json` and
`validation/revisions.json`: revisions with verdict, state hash, operation and
time; the last 15 operations with failed checks and reasons; the picture index;
and the key numbers of the latest operation. Project report:
`.lelu-engineering/projects/h1-58-vest/validation/report.md`, copy at
`evidence/phase-4/report-vest.md`.

---

## Pictures opened (Phase 4)

| Picture | One sentence |
| --- | --- |
| `evidence/phase-4/vest-shoulder-edge.png` | Grey front silhouette of the vest with a green fitted curve on the left shoulder and a red circle at the largest deviation on top of the shoulder. |
| `evidence/phase-4/cylinder-top-edge.png` | Grey rectangle of the cylinder with a straight green line along its top edge — no wobble. |
| `evidence/phase-4/vest-defects.png` | Vest front view labelled "defects front 140918 tris size 408.44 × 341.84 × 227.15 mm scale 0.9725 mm/px" with thousands of short red boundary-edge marks spread over the whole surface. |
| `evidence/phase-4/r31-vs-r33-front-diff.png` | Grey agreement region of the front silhouettes (an oval ring with an inner diagonal), no red or blue pixels — the two rounds agree exactly. |
| `evidence/phase-4/obs-vest-front.png` | Shaded grey vest front from the automatic observation render: straps, node circles, holes, scalloped bottom, caption 140918 tris at 0.9725 mm/px. |
| `evidence/phase-4/obs-vest-3q.png` | Same vest from az 30 / el 15 showing the torso curve, the armhole openings and the bottom bays. |
| `evidence/phase-4/obs-vest-diff.png` | Fully black — zero changed pixels against the previous revision's front render. |
| `evidence/phase-4/rollback-before.png` | Front render of the broken bracket (1032 triangles, 60 × 40 × 20 mm, 0.1429 mm/px): a flat grey rectangle, the missing faces are on the back so the silhouette looks intact. |
| `evidence/phase-4/rollback-after.png` | The same grey rectangle after restore; visually identical to before, the proof is in the hashes and the checks. |
| `evidence/phase-4/bracket-pdf.png`, `bracket-svg.png` (in `evidence/phase-3/`) | Clean drawing after the SVG font fix. |

## What is still open

1. **Self-intersection and thin-wall checks are capped** (2000 and 50,000
   faces); on the vest they return UNKNOWN with the reason. A spatial-index
   self-intersection check and a BVH thickness check are needed for large meshes.
2. **Auto-render cost on the vest is 21.9 s.** A coarser observation scale or a
   cached render is needed before it can run inside an interactive edit loop.
3. **Repair does not fit.** Voxel remesh at 4 mm drifts 9.5 mm; a surface
   reconstruction (for example a watertight wrap with small pitch, then
   projection back) is a Phase 6 task, not a 0.3 mm repair.
4. **Hole check only sees boundary loops** (open shells / sheet holes); a
   drilled small hole in a closed solid is not detected yet.
