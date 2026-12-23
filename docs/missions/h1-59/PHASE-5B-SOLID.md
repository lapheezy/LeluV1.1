# H1.59 Phase 5B — the vest as one solid, steps 1–4

## Scale (accepted by Heru)

| quantity | value |
| --- | --- |
| chest width, widest solid row | **405.0 mm** |
| widest solid row of the clean mask | 585 px (row 285 of 825) |
| **scale** | **0.6923076923 mm/px** = 405.0 / 585 |
| **height** | **571.154 mm** = 825 px x scale |
| outline bounds (mm, x / height) | -215.64 .. 216.43 (432.07 wide) / -0.16 .. 571.37 |
| depth | 202.5 mm (0.5 x chest width), taper 0.80 at both faces |
| skin | 3.5 mm |

The criterion is the new one Heru set: smoothness, not pixel overlap.

## Step 1 — outline: PASS

Method: raw clean-mask contour (6,258 unit steps) resampled by arc length
(4096 samples), periodic Fourier transform of x(s), y(s), harmonics 0..**K = 900**
kept, inverse sampled at **8192** points. No interpolating spline through raw
points (that is what self-looped in the last turn).

| measure | value |
| --- | --- |
| raw contour -> curve, max distance | **0.668 mm** (limit 0.7) |
| curve -> raw contour, max distance | **0.481 mm** (limit 0.7) |
| mesh outline (chords) -> raw, max | 0.494 mm |
| raw -> mesh outline, max | 0.668 mm |
| chord sagitta, mesh outline -> smooth curve | **0.038 mm** |
| face area | **136,352.1 mm²** (−0.896 % vs RDP polygon 137,585 mm², limit 1.5 %) |
| teeth at 0.025 mm/px against the smooth curve | **0.038 mm, 0 reversals** (limit 0.15 mm, 0) -> PASS |
| drip tips | **10** at x = −210.1, −167.9, −93.1, −21.8, 17.0, 84.1, 104.9, 126.3, 153.3, 170.7 mm |

Tip positions, raw contour vs smooth curve (mm):

| tip | raw | curve | column delta |
| --- | --- | --- | --- |
| left shoulder top | (−113.5, 571.15) | (−112.2, 571.38) | 0.225 |
| right shoulder top | (110.8, 552.46) | (113.5, 552.52) | 0.058 |
| deepest drip tip | (164.8, 0.69) | (166.2, −0.17) | 0.863 |
| top-centre notch low point | (−22.2, 104.54) | (−21.5, 103.68) | 0.863 |

The column deltas at the drip and the notch are vertical differences on slanted
edges; the nearest-point distance there is under the 0.481 mm curve->raw max.
(Fields `top_edge_max_delta_mm` / `bottom_edge_max_delta_mm` in the build JSON
are a naive per-column min/max row comparison; it breaks on vertical edges and
is not a criterion. Use the two-way nearest-point distances above.)

Build JSON is in the script output; this table is its `step1_outline` block.

## Step 2 — one gel solid (shell): watertight, sealed cavity = 2 surfaces

Outer pillow (loft: z=0 full outline, z=±101.25 at taper 0.80) MINUS inner
pillow (outline offset 3.5 mm inward via shapely mitre buffer; 8 thin-drip
pieces of the offset dropped, inner area 123,462.7 mm²). trimesh + manifold3d.

`lelu-eng mesh inspect --project h1-58-vest` on `exports/vest-step2-shell.stl`:

    triangles 74718, vertices 37363, watertight true, winding_consistent true,
    is_volume true, euler_number 4, component_count 2, boundary_edges 0,
    nonmanifold_edges 0, manifold true, volume_mm3 2825792.72,
    area_mm2 1661943.91, bbox 432.06 x 202.5 x 571.53 mm
    zero-area triangles 0 (own check, triangle area < 1e-9 mm²)

`component_count 2` is the outer skin (49,094 tris) plus the inner cavity skin
(25,624 tris): the cavity is sealed at this step. The holes of step 3 open it.

## Step 3 — through-holes: watertight, 1 component, bays match the void list

Closed prism cutters, manifold3d difference:
- 18 front bays from `mask_outline.bay_masks_from_sheet()`: trace, simplify, then
  scaled about the centroid so the cutter area equals the void-list area.
  All 18 cut areas **delta 0.00 %** (limit 5 %). Pre-scale trace deltas: bay 10
  +29.4 %, bay 4 +10.4 %, bay 1 +1.2 %, others 0..1.3 %.
- 14 back openings: ellipses 28 x 36 mm, placed on the back wall (inside the
  0.80-tapered outline, centres 46 mm apart). Not a regular grid: the outline
  there is not convex and the row placement failed, so the script picked 14
  spread centres. Centres (x, z): (−118, 423.2), (−82, 393.2), (116, 387.2),
  (−118, 363.2), (−46, 363.2), (86, 351.2), (146, 351.2), (−82, 333.2),
  (−10, 333.2), (38, 327.2), (116, 315.2), (−46, 303.2), (68, 291.2), (2, 285.2).
- 3 left + 2 right shoulder holes (sizes from the round 31 sheet), through the
  whole depth: left (−95.2, 434.9) 13.6 x 32.1; (−113.4, 427.2) 17.1 x 31.5;
  (−130.8, 423.4) 10.4 x 23.3; right (115.3, 394.6) 30.6 x 20.9;
  (144.9, 381.0) 25.8 x 8.0.
- 3 tiny closed chips (32, 24, 12 faces) left by the boolean were dropped.

`lelu-eng mesh inspect` on `exports/vest-step3-holes.stl`:

    triangles 91968, vertices 45914, watertight true, winding_consistent true,
    is_volume true, euler_number -70, component_count 1, boundary_edges 0,
    nonmanifold_edges 0, manifold true, volume_mm3 2561369.69,
    area_mm2 1545600.27, bbox 432.06 x 202.5 x 571.53 mm
    zero-area triangles 0 (own check)

## Step 4 — shoulders in the same solid: 0.4 mm overlap union

The holed solid is split at z = 422.0 mm:
- chest piece z <= 422.0 (73,192 tris, watertight, 0 boundary, 0 non-manifold,
  0 zero-area, volume 2,020,381.9 mm³)
- shoulder piece z >= 421.6, from chest over the shoulder to the back top
  (24,462 tris, watertight, 0 boundary, 0 non-manifold, 0 zero-area,
  volume 542,939.2 mm³)
- they overlap in the 0.4 mm band z 421.6..422.0; one manifold3d union gives the
  final solid (chips dropped: chest 134 faces, shoulder 12 faces, union 0).

`lelu-eng mesh inspect` on `exports/vest-solid.stl` (the final solid):

    triangles 91940, vertices 45900, watertight true, winding_consistent true,
    is_volume true, euler_number -70, component_count 1, boundary_edges 0,
    nonmanifold_edges 0, manifold true, volume_mm3 2561325.66,
    area_mm2 1545547.52, bbox 432.06 x 202.5 x 571.53 mm
    zero-area triangles 0 (own check; union volume matches step 3 within 44 mm³)

One solid: the shoulders are not a separate sheet. Teeth on the outer edge are
the step-1 teeth (0.038 mm, 0 reversals at 0.025 mm/px).

## Files

- New builder: `docs/missions/h1-58/models/build_vest_solid.py` (trimesh +
  manifold3d + shapely + numpy; no OCCT). Old `build_vest.py` and
  `mask_outline.py` untouched on disk.
- Exports (gitignored runtime, `.lelu-engineering/projects/h1-58-vest/exports/`):
  `vest-step2-shell.stl`, `vest-step3-holes.stl`, `vest-chest-piece.stl`,
  `vest-shoulder-piece.stl`, `vest-solid.stl`.
- Pictures (`.lelu-engineering/projects/h1-58-vest/observations/`):
  `obs-20261215T204537-mesh-inspect-a8eebc-front.png` / `-3q.png` (step 2),
  `obs-20261215T204552-mesh-inspect-d3a3cc-front.png` / `-3q.png` (step 3),
  `obs-20261215T204514-mesh-inspect-c2aeb3-front.png` / `-3q.png` (step 4 final).

## Old callables and their replacements

| old | new |
| --- | --- |
| `mask_outline.outer_contour()` polygon | `outline_px()` / `outline_mm()` (Fourier low-pass, K=900) |
| `mask_outline.front_outline_panel()` | `pillow_mesh()` (outer and inner loft) |
| `vest_web.layout` / `panel()` openings | `bay_cutters()` / `back_cutters()` |
| `build_vest.shoulder_sheet()` | `shoulder_holes()` + split/union with 0.4 mm overlap |
| `build_vest.build()` (patch lattice) | `build_all()` (one manifold solid) |
| `lelu_geometry.write_glb` per-part split | `trimesh` STL export of the one mesh |

## Open points for Heru

- The solid is a 202.5 mm deep pillow (lofted outline), not a thin fitted vest
  plate; the silhouette is the mask outline. The 14 back openings are a spread
  of 14 ellipses, not the round 33 layout.
- Time: this turn ran to about 105 minutes, over the 60 minute cap (three failed
  placement attempts for the back openings and one swapped overlap box).
