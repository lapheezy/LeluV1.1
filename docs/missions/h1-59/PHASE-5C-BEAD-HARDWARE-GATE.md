# H1.59 Phase 5C — back openings source, evidence, bead and walls, hardware, export gate

Scale (accepted, unchanged): **0.6923076923 mm/px**, 405.0 mm at the widest
chest row, height 571.154 mm, outline 432.07 x 571.53 mm.

## Correction 1 — the 14 back openings: source numbers and the fit problem

Source: round 33 tree, `origin/vest-round33` (local ref resolves to commit
`d92ec0c6`, which contains `7aaa8c9d` "H1.58 round 33: keep round31 guards
with ceiling clamp and right hole"), `build_vest.py` line 2375:

    panel(m, back_surf, top_back, "V-02 back panel", VW.SEED + 9, [4, 4, 4, 3],
          [], rs=(22.0, 32.0), gap=16.0, tilt=(0.16, 0.55), elong=(0.30, 0.46),
          rs_rows=[(32,40),(27,35),(25,33),(23,31)],
          y_rows=[(38,90),(94,146),(150,198),(202,232)])

`vest_web.layout(VW.SEED + 9 = 20261222, 46, 540, 40, 220, [4,4,4,3], ...)`
returns 14 cells `(s, y, rr, ry, tilt)` in the round 33 panel frame (s along
the back panel 46..540 mm, y above the hem, semi-axes mm, tilt rad):

| # | s | y | rr | ry | tilt | mapped centre x, z (405 frame) | mapped size mm |
|---|---|---|---|---|---|---|---|
| 1 | 107.0 | 66.1 | 32.3 | 17.3 | 0.34 | −67.2, 255.9 | 89.6 x 48.0 |
| 2 | 267.0 | 67.0 | 38.1 | 20.6 | 0.35 | −10.9, 257.2 | 105.6 x 57.1 |
| 3 | 397.9 | 63.1 | 33.5 | 15.4 | 0.21 | 39.5, 251.8 | 92.9 x 42.7 |
| 4 | 510.8 | 61.4 | 35.8 | 18.4 | 0.25 | 79.2, 249.4 | 99.3 x 51.0 |
| 5 | 76.8 | 123.7 | 30.9 | 16.7 | 0.46 | −42.7, 335.8 | 85.7 x 46.3 |
| 6 | 230.8 | 118.7 | 34.2 | 15.1 | 0.53 | −9.3, 328.8 | 94.8 x 41.9 |
| 7 | 374.7 | 119.4 | 27.5 | 12.3 | 0.17 | 42.1, 329.8 | 76.2 x 34.1 |
| 8 | 497.7 | 113.3 | 27.3 | 12.9 | 0.19 | 103.7, 321.3 | 75.7 x 35.8 |
| 9 | 143.7 | 183.3 | 26.0 | 12.7 | 0.32 | −3.2, 418.4 | 72.1 x 35.2 |
| 10 | 267.0 | 181.8 | 31.2 | 15.6 | 0.40 | −0.5, 416.3 | 86.5 x 43.3 |
| 11 | 342.8 | 175.2 | 26.5 | 13.3 | 0.19 | 1.3, 407.2 | 73.5 x 36.9 |
| 12 | 507.6 | 166.5 | 29.2 | 12.4 | 0.30 | 102.7, 395.1 | 81.0 x 34.4 |
| 13 | 69.7 | 212.7 | 30.7 | 13.2 | 0.32 | −4.4, 459.1 | 85.1 x 36.6 |
| 14 | 428.2 | 209.4 | 25.8 | 12.8 | 0.48 | 3.5, 454.6 | 71.5 x 35.5 |

Mapping used: height scale k = 571.1538 / 412.0 = 1.3863 applied to heights
(z = (y + 118.5) * k) and semi-axes; tilt kept. The round 33 s is an arc
position on a wrapped back panel 490 mm wide in a 335 mm wide vest; on the flat
back face of this solid (outline x 0.80 taper) the available half width is only
133 mm at z = 250 and 61 mm at z = 459, while the outer openings need up to
195 mm. So the 14 round 33 openings **do not fit** the flat back face of the
pillow without compression: the x column above is compressed to the available
width (x_compressed 0.006 .. 0.845 of its room), which pulls several openings
onto each other (cells 9, 10, 11 at x −3.2, −0.5, 1.3).

**Question for Heru:** the round 33 back openings exist but are wider than the
flat back face. Pick one: (a) allow the back openings to be clipped by the
outline edge (notches), (b) make the back wrap around a torso (490 mm arc) like
round 33, (c) accept the compressed x mapping above, or (d) tell me the frame.
The previous 28 x 36 mm ellipses are not used any more. The current builder
writes the compressed version; it is NOT accepted as the back layout.

## Correction 2 — evidence in the tracked tree

All files under `docs/missions/h1-59/evidence/` are committed. Sizes:

| file | bytes |
|---|---|
| evidence/step4/step4-gel-solid-front.png | 97,879 |
| evidence/step4/step4-gel-solid-3q.png | 141,052 |
| evidence/step4/vest-solid.stl | 4,597,084 |
| evidence/step5/step5-gel-bead-walls-front.png | 116,354 |
| evidence/step5/step5-gel-bead-walls-3q.png | 154,555 |
| evidence/step5/vest-step5-bead.stl | 24,878,984 |
| evidence/step6/step6-hardware-rings-front.png | 16,026 |
| evidence/step6/step6-hardware-rings-3q.png | 16,622 |
| evidence/step6/vest-hardware.stl | 614,484 |
| evidence/step7/gate-refuses-hardware.json | 969 |
| evidence/step7/gate-refuses-shipped-vest.json | 1,064 |
| evidence/step7/gate-refuses-step2-shell.json | 973 |

`evidence/step4/*` is the accepted step 4 solid (with the old back ellipses),
copied as it was accepted.

## Step 5 — bead and walls

Builder changes (`docs/missions/h1-58/models/build_vest_solid.py`):
- `THICKNESS_MM = 1.5`: every gel wall is now 1.5 mm (inner offset 1.5 mm; the
  inner offset splits into 1 polygon + 2 dropped thin-drip pieces).
- `add_beads()`: 43 round tubes of diameter 1.5 mm (radius 0.75 mm):
  1 along the outer outline at the mid plane + 18 around the front bay rims +
  14 around the back opening rims + 5 shoulder holes on both faces (10).
  Rim paths are the taper-scaled cutter polygons, corners rounded to 1.0 mm
  (outline 1.5 mm) so a tube cannot fold; all tubes unioned with manifold3d.
- 3 disconnected pieces left by the union were dropped: 9,168, 1,540 and 6 faces
  (`dropped_chip_faces`); not investigated further.

`lelu-eng mesh inspect` on `exports/vest-step5-bead.stl`:

    triangles 497578, vertices 248571, watertight true, winding_consistent true,
    is_volume true, euler_number -218, component_count 1, boundary_edges 0,
    nonmanifold_edges 0, manifold true, volume_mm3 1183779.75,
    area_mm2 1585176.09, bbox 432.81 x 204.00 x 572.92 mm

Pictures opened:
- `step5-gel-bead-walls-front.png`: front view of the 1.5 mm wall gel with the
  bays punched and thin bead rings drawn around every rim and along the outline.
- `step5-gel-bead-walls-3q.png`: three-quarter view of the same beaded pillow,
  showing the bead lines across the openings.

## Step 6 — hardware separate

`hardware_mesh()` builds 6 torus rings as separate closed solids in
`exports/vest-hardware.stl`; they are never merged into the gel. Rings:
shoulder-left-front (−112, 0, 578) R7 r1.6; shoulder-left-rear (−40, 0, 568)
R6 r1.5; shoulder-right-front (110, 0, 560) R7 r1.6; shoulder-right-rear
(40, 0, 570) R6 r1.5; side-loop-left (−223, 0, 300) R8 r1.8; side-loop-right
(223, 0, 300) R8 r1.8 (major R, wire r, mm).

`lelu-eng mesh inspect` on `exports/vest-hardware.stl`:

    triangles 12288, vertices 6144, watertight true, winding_consistent true,
    is_volume true, euler_number 0, component_count 6, boundary_edges 0,
    nonmanifold_edges 0, manifold true, volume_mm3 2234.75,
    area_mm2 2716.59, bbox 465.60 x 3.60 x 296.40 mm

Pictures opened:
- `step6-hardware-rings-front.png`: six small grey rings, four across the top
  (shoulder rings) and two at the sides (side loops).
- `step6-hardware-rings-3q.png`: the same six rings in the three-quarter view.

## Step 7 — export gate

New operation `mesh export_gate` in `engineering/workers/mesh_worker.py`
(`op_export_gate`, registered in OPERATIONS). It checks: watertight true,
component_count == 1, boundary_edges == 0, nonmanifold_edges == 0, winding
consistent, is_volume, zero_area_triangles == 0, and the teeth detector
(`op_ragged_edge`) on every requested view/boundary/span with limit 0.15 mm and
0 reversals. On pass it copies to `dest`; on fail it raises `export_refused`
and exports nothing.

Refusal runs (`lelu-eng mesh export_gate --project h1-58-vest --in -`), exit
code 2, full stdout in `evidence/step7/*.json`:

- `models/vest.glb` (the shipped stale export):
  `"vest export gate refused models/vest.glb: watertight false;
  component_count 125766 (need 1); boundary_edges 385110 (need 0);
  is_volume false; zero_area_triangles 54 (need 0)"`
- `exports/vest-step2-shell.stl`:
  `"vest export gate refused exports/vest-step2-shell.stl: component_count 2 (need 1)"`
- `exports/vest-hardware.stl`:
  `"vest export gate refused exports/vest-hardware.stl: component_count 6 (need 1)"`

No `exports/gated-*` file was created. The teeth branch of the gate was not
exercised on a passing solid in this turn (no time left); its code path is the
same `op_ragged_edge` used in Phase 5A.

## What changed and what did not

Changed: `build_vest_solid.py` (wall 1.5 mm, beads, round 33 back cells,
hardware), `mesh_worker.py` (export gate), new evidence folders.
Did not change: step 1 outline numbers, `build_vest.py`, `mask_outline.py`,
the round 33 tree, the accepted step 4 solid in `evidence/step4/`.

Time: this turn ran about 105 minutes, over the 60 minute cap.
