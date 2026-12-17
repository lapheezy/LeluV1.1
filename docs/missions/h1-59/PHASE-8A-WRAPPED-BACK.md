# H1.59 Phase 8A — wrapped back (490 mm arc) and round 33 back openings

Heru chose option (b): the back is wrapped with a 490 mm arc. The old flat
266 / 122 mm back face is not used.

Base: branch `mission/h1-59-universal-visual-engineering`, commit `042ac5fb`.
Scale unchanged: **0.6923076923 mm/px**, chest 405.0 mm, height 571.154 mm.

## Geometry

- The torso is a smooth loft of horizontal ellipses stacked in height.
  At each height `z` the section has centre `xc(z)`, half-width `rx(z)` and
  half-depth `rz(z) = WRAP_DEPTH_RATIO * rx(z)`.
- `WRAP_DEPTH_RATIO = 0.49812735810474745` is chosen so an ellipse with
  `a = 202.5 mm` has a rear half arc of exactly **490.0 mm**
  (`2 a E(1 - (b/a)^2) = 490.0`). Full depth at the chest is 201.798 mm.
- `rx(z)` and `xc(z)` come from the accepted outline row extents: a +-8 mm
  minimum/maximum envelope, a Gaussian smoothing of 2.5 mm along height and a
  0.02 mm cover margin. Every raw outline row is inside its section ellipse
  (`profile_covers_outline_rows: true`).
- Outer body = ellipse loft (96 segments around, 1 mm rings) intersected with
  the exact accepted outline prism extruded along depth. Inner body = same
  loft shrunk 1.5 mm intersected with the outline prism offset 1.5 mm inward.
  Shell = outer minus inner (1.5 mm gel walls). Two thin-drip pieces of the
  inner offset were dropped (same as the accepted 1.5 mm wall build).
- Holes cut through the shell: 18 front bays (existing cutter polygons),
  14 back openings (below), 5 shoulder holes (3 left + 2 right, unchanged
  positions and sizes). No chip was dropped from the final boolean.

### Size check

| quantity | value |
| --- | --- |
| widest row width | **405.061 mm** at z = 372.6 mm |
| chest-row ellipse half-width rx | 202.556 mm |
| rear half arc of chest-row ellipse | **490.136 mm** (nominal 490.0) |
| back depth (full) | 201.798 mm |
| bbox X x Y x Z | 432.063 x 201.798 x 571.531 mm |
| wall thickness | 1.5 mm |

`lelu-eng mesh inspect` on `vest-step8a-wrapped-back.stl` (exit 0, saved in
`evidence/step8a/step8a-inspect.json`):

    vertices 109059, triangles 218250, volume_mm3 906834.47,
    area_mm2 1237696.17, watertight true, winding_consistent true,
    is_volume true, euler_number -66, component_count 1,
    boundary_edges 0, nonmanifold_edges 0, manifold true

## Round 33 back openings on the wrapped back

Source cells unchanged: round 33 `vest_web.layout(VW.SEED+9, 46, 540, 40, 220,
[4,4,4,3], ...)` at `origin/vest-round33` (`d92ec0c6`), 14 cells
`(s, y, rr, ry, tilt)`.

Mapping:

- Arc coordinate `u = s - 48` mm, 0..490, is the arc length along the rear
  half of the nominal chest ellipse from the left seam to the right seam.
- The arc spacing and the arc-direction semi-axis `rr` stay at round 33
  millimetres (the accepted chest circumference matches round 33's 980 mm
  circumference). Height and vertical semi-axis scale by
  `k = 571.1538 / 412.0 = 1.3863`; tilt kept.
- At each height the panel arc `u` is spread between the real body row's left
  and right edges on the wrapped ellipse. Thin side strands narrower than
  50 mm at that row do not move the seam; shoulder lobes count as body.
  Openings that reach past a seam are clipped at `u = 0` or `u = 490`.
- All 14 openings were cut; no pair overlaps. Footprint inside the outline is
  97.3..100 %.

| cell | u mm | centre x, y, z mm | size arc x height mm | seam clip % | outline overlap % |
| --- | --- | --- | --- | --- | --- |
| 1 | 59.0 | -119.2, 80.0, 255.9 | 64.6 x 48.0 | 0.00 | 100.0 |
| 2 | 219.0 | 2.3, 97.2, 257.2 | 76.2 x 57.1 | 0.00 | 100.0 |
| 3 | 349.9 | 104.6, 79.2, 251.8 | 67.0 x 42.7 | 0.00 | 100.0 |
| 4 | 462.8 | 174.6, 32.5, 249.4 | 71.6 x 51.0 | 6.32 | 99.7 |
| 5 | 28.8 | -87.8, 84.5, 335.8 | 61.8 x 46.3 | 0.23 | 100.0 |
| 6 | 182.8 | 21.5, 98.9, 328.8 | 68.4 x 41.9 | 0.00 | 100.0 |
| 7 | 326.7 | 123.4, 83.4, 329.8 | 55.0 x 34.1 | 0.00 | 100.0 |
| 8 | 449.7 | 194.5, 40.9, 321.3 | 54.6 x 35.8 | 0.00 | 100.0 |
| 9 | 95.7 | -117.5, 71.6, 418.4 | 52.0 x 35.2 | 0.00 | 100.0 |
| 10 | 219.0 | -10.2, 96.7, 416.3 | 62.4 x 43.3 | 0.00 | 100.0 |
| 11 | 294.8 | 58.6, 96.8, 407.2 | 53.0 x 36.9 | 0.00 | 100.0 |
| 12 | 459.6 | 202.0, 37.2, 395.1 | 58.4 x 34.4 | 0.00 | 100.0 |
| 13 | 21.7 | -161.2, 31.5, 459.1 | 61.4 x 36.6 | 8.04 | 97.3 |
| 14 | 380.2 | 129.7, 74.4, 454.6 | 51.6 x 35.5 | 0.00 | 100.0 |

`x` is width, `y` is depth on the back (+y), `z` is height.

## Pictures (build scale, 0.6923 mm/px)

Each picture has the size text on it: `chest 405.0 mm | wrapped back arc
490.0 mm | height 571.2 mm | 0.6923 mm/px`, plus the renderer caption with
the bbox size and scale.

- `step8a-wrapped-back-front.png` (717 x 918): front view at build scale, the
  wrapped body with the 18 front bays, shoulder holes and the round 33 back
  openings visible through the shell.
- `step8a-wrapped-back-back.png` (717 x 918): back view at build scale, the
  curved back with the 14 round 33 openings at their arc positions.
- `step8a-wrapped-back-3q.png` (653 x 950): front three-quarter view showing
  the depth and curved back sides.
- `step8a-wrapped-back-3q-rear.png` (653 x 950): rear three-quarter view
  showing the wrapped back surface and its openings.

## Evidence (tracked, committed and pushed)

| file | bytes |
| --- | --- |
| docs/missions/h1-59/evidence/step8a/step8a-wrapped-back-front.png | 144312 |
| docs/missions/h1-59/evidence/step8a/step8a-wrapped-back-back.png | 137315 |
| docs/missions/h1-59/evidence/step8a/step8a-wrapped-back-3q.png | 393260 |
| docs/missions/h1-59/evidence/step8a/step8a-wrapped-back-3q-rear.png | 360533 |
| docs/missions/h1-59/evidence/step8a/vest-step8a-wrapped-back.stl | 10912584 |
| docs/missions/h1-59/evidence/step8a/vest-step8a-wrapped-back-report.json | 11103 |
| docs/missions/h1-59/evidence/step8a/step8a-inspect.json | 1159 |

## What changed and what did not

Changed: `docs/missions/h1-58/models/build_vest_solid.py` adds the wrapped
back profile, ellipse loft, round 33 curved-back cutters and `--stage 8a`
(with `--render-dir`); new evidence under `docs/missions/h1-59/evidence/step8a/`;
this report and the journal entry.

Did not change: `build_vest.py`, `mask_outline.py`, the round 33 tree, the
accepted step 1 outline numbers, evidence for step 4–7, and the default
`build_all()` path (still the old compressed back until Pieces B–E update the
beads, hardware and gate wiring).

## Notes / open points for the next pieces

- Pieces B (dropped faces in the step 5 union), C (ring contact), D (gate pass
  and teeth branch) and E (acceptance run) are not done in this piece.
- Four openings cross a seam slightly and are clipped there (cells 4 and 13
  by 6.3 / 8.0 %, cells 5 by 0.2 %); this matches round 33's allowance around
  the seam edge.
- The top and hem are clipped by the exact outline prism, so their cut rims
  show fine flat facets in the three-quarter render; this is a shading effect
  of the cut rim, not a hole or a non-manifold defect (inspect is clean).
- Time for Piece A: about 30 minutes, under the 45 minute stop.
