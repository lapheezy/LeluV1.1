# H1.59 Phase 5B — the vest as one solid, steps 1–4

## Scale and height (authority)

| quantity | value |
| --- | --- |
| chest width, widest solid row | **405.0 mm** |
| widest solid row of the clean mask | 585 px (row 285 of 825) |
| **scale** | **0.6923076923 mm/px** = 405.0 / 585 |
| mask raster | 624 x 825 px |
| **height** | **571.154 mm** = 825 px x scale |

The mask box is 624 px wide but the widest solid row is 585 px, so 405 mm at
that row gives 0.6923 mm/px and a height of 571.2 mm, not the 536 mm estimate
(in that estimate the widest row was assumed to be the whole 624 px box: 405 /
624 = 0.6490 mm/px x 825 px = 535.5 mm). 405 mm wide is exact; 571.2 mm is the
mask's own proportion at that width. The exact boundary trace of the clean
mask is 432.0 mm wide x 571.2 mm tall (drip tips at the bottom, shoulder tips
at the top, wider than the widest chest row).

## Result: STOPPED AT STEP 1 — outline FAIL

| step | status | measured |
| --- | --- | --- |
| 1 outline | **FAIL** | best smooth closed spline IoU **0.945** against the scaled mask (need >= 0.985); exact pixel trace 0.989; RDP(2.84 px) polygon 0.983; prototype builder outline (N=80) 0.776 with bbox 393.7 x 490.3 mm (height lost: 490 not 571) |
| 2 one gel solid | prototype built, **not accepted** | OCCT loft + inner offset 3.5 mm + difference: outer valid, inner valid, shell valid, 1 solid, shell volume 3,117,333 mm^3, depth 202.5 mm, 3.4 s. Not yet checked watertight / components / boundary / non-manifold / zero-area, not through the observation record, no pictures |
| 3 through-holes | **not started** | — |
| 4 shoulders | **not started** | — |

Tooth check (ragged_edge at 0.025 mm/px) was not run: there is no accepted
outer edge to check yet. No pictures were produced or opened.

## What failed and why

The clean mask outline is a pixel staircase: 6,258 unit steps, 432 x 571 mm of
boundary with drips, notches and stair wiggles at 1–3 px. Measured against the
filled clean mask (same raster, PIL pixel-centre convention):

| outline | IoU | note |
| --- | --- | --- |
| exact trace, 6258 vertices | 0.989 | rasterises 1.1 % larger than the mask (half-pixel boundary at pixel corners); this is the ceiling for this rasterisation |
| RDP(2.84 px), 6258 pts (same trace) | 0.983 | below 0.985 already |
| smoothed polygon, sigma 1.5 px, N=320 | area 137,585 mm^2 vs filled 136,354 (max IoU 0.991) | |
| **periodic spline through N=320, sigma 1.5 px** | **0.945** | best smooth candidate; spline face area 128,493 vs polygon 137,585 (0.934) |
| periodic spline through N=260, sigma 1.5 px | 0.930 | area ratio 1.019 |
| periodic spline through N=260, sigma 2.5 px | 0.884 | |
| periodic spline through raw RDP contour (n=310 earlier probe, eps 2.84) | face area 104,159 vs polygon 136,491 (0.76) | OCCT `Spline(..., periodic=True)` through dense stair points self-loops |
| prototype builder: N=80, sigma 2.0 px | 0.776, bbox 393.7 x 490.3 mm | valid face, but loses the drips/shoulder tips |

Conclusions from these numbers:

* An interpolating cubic spline through the staircase vertices (dense) loops
  in OCCT and loses up to 24 % of the area.
* Smoothing enough to make the spline stable (sigma >= 1.5 px) rounds the stair
  features and the drips; IoU falls to ~0.93–0.95, well under 0.985.
* The OCCT approximating fit (`GeomAPI_PointsToBSpline`) is not usable here:
  this OCP wheel (build123d 0.14) has no `TColgp_Array1OfPnt` /
  `TColgp_HArray1OfPnt` bindings (`dir(OCP.TColgp)` is empty, `OCP` has no
  `TColgp_Array1OfPnt`), so its point-array argument cannot be built.
* Even a perfect boundary sits at 0.989 under this rasterisation, so the
  outline must track the mask boundary to about +-0.3 px.

## Proposed fix for the next turn

1. Least-squares periodic cubic B-spline fit in numpy to the raw contour
   (cyclic normal equations, ~200–300 knots), tolerance ~0.2 px (0.14 mm).
2. Evaluate the fitted B-spline at dense parameter samples and pass ~100–150
   well-spaced samples (or the fitted poles evaluated at ~600 points if stable)
   to `bd.Spline`; verify face area = contour area within 0.5 % and IoU >= 0.985
   before any solid work.
3. If the spline still loops, fall back to a closed wire of the fitted curve
   sampled at 1.0 mm; report the deviation from "one closed spline".
4. Then the prototype shell (already valid) with holes (18 front bays, 14 back
   openings, 3+2 shoulder holes) and the 0.4 mm overlap shoulder union, all
   through the observation record with silhouette and teeth checks.

## Files

* New: `docs/missions/h1-58/models/build_vest_solid.py` (prototype builder;
  status WIP, outline fails).
* Prototype STL (gitignored runtime, not committed):
  `.lelu-engineering/projects/h1-58-vest/exports/vest-solid.stl`.
* Old builders untouched on disk: `docs/missions/h1-58/models/build_vest.py`,
  `docs/missions/h1-58/models/mask_outline.py`.

## Old callables and their replacements

| old | new |
| --- | --- |
| `mask_outline.outer_contour()` + `front_outline_panel()` | `build_vest_solid.outline_points_px()` / `outline_face()` |
| `build_vest.build()` (patch lattice, per-part mesh soup) | `build_vest_solid.build()` -> `build_shell()` (OCCT loft, offset, difference) |
| per-part `write_glb` export | `bd.export_stl` of the single solid |

Not yet written (steps 3–4): `cut_holes()` replacing `vest_web.layout` /
`panel()` openings and `build_vest.shoulder_sheet` (shoulder union with 0.4 mm
overlap).
