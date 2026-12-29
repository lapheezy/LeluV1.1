# H1.59 Phase 8B — the three dropped step 5 pieces, traced and fixed

The old flat step 5 union (`vest-solid.stl` + 43 bead tubes) split into four
parts. `drop_small_parts()` kept the main 497,578-face solid and silently
dropped three pieces: **9,168**, **1,540** and **6** faces. This piece
identifies each one, fixes the bead placement and the union cleanup, and
re-runs the union with no dropped part.

## What each dropped piece was

Full record: `evidence/step8b/dropped-pieces.json`.

| dropped faces | what it was | why it was separate |
| --- | --- | --- |
| **9,168** | the whole **front bay 8 bead tube** (1.5 mm round tube, 4,584 verts, volume 312.31 mm3, area 904.59 mm2, bbox x 140.2..163.9, y -102.0..-100.5, z 273.5..355.3) | `add_beads()` scaled the front cutter path by `TAPER` (0.8) and put it on the fixed `Y = -half` plane. The real front skin is tapered; the scaled path fell inside the neighbouring bay 2 hole, so the tube missed the solid completely. |
| **1,540** | the **back bead of shoulder hole 5** (right small 25.8 x 8.0 mm at [142.9, 433.0]); the raw bead has 1,568 faces and the union trimmed it to 1,540 | `add_beads()` applied `TAPER` a second time to shoulder-hole cutter coords that were already in tapered-face coordinates. The bead path moved from [130..156, 429..437] to [103..125, 400..407] on the fixed `Y = +half` plane and missed its rim. |
| **6** | a **boolean micro-debris shell**, not a bead: 5 verts, volume ~0 mm3, area 0.00195 mm2, bbox 0.11 x 0.06 x 0.12 mm near (-15.6, -0.7, 109.5) | manifold union left a tiny closed numerical shell next to the outline bead. |

The 9,168-face part matched the front bay 8 bead mesh exactly (same face
count, same vertices). The 1,540-face part matched the shoulder-hole 5 back
bead after union trimming.

## Before and after face counts

| stage | faces | parts | dropped |
| --- | --- | --- | --- |
| old raw union | **508,292** | 4: 497,578 + 9,168 + 1,540 + 6 | 3 pieces (9,168 / 1,540 / 6) |
| old after `drop_small_parts` | 497,578 | 1 | 3 pieces lost |
| fixed raw union | **556,496** | 3: 556,486 + 6 + 4 micro-debris faces | none real |
| fixed after debris cleanup and split | **556,486** | **1** | **0** |

The fixed beaded solid: 277,719 vertices, 556,486 triangles, watertight true,
winding consistent true, volume 1,186,195.2 mm3, area 1,590,600.7 mm2, bbox
432.81 x 204.00 x 572.92 mm, **1 component**, `dropped_chip_faces: []`.

## The fix

In `docs/missions/h1-58/models/build_vest_solid.py`:

- `add_beads()` now uses the **raw cutter XZ coordinates** (the coordinates the
  cutters actually cut) and `pillow_surface_depth()` to put each front, back
  and shoulder bead on the real tapered skin. It no longer applies `TAPER` a
  second time and no longer puts every bead on the fixed `|Y| = half` plane.
- `tube_mesh()` accepts a per-point depth array, so a bead follows the sloped
  skin instead of a flat plane.
- The union result removes only sub-1e-4 mm3 / sub-0.01 mm2 micro-shell
  debris (10 faces in this run) before splitting. `drop_small_parts()` then
  returns no chips. No bead or solid part is removed.

## Wrapped build

The step 8a wrapped-back solid is independent of this old flat bead union:
`evidence/step8a/vest-step8a-wrapped-back.stl` splits into **1 component**
(218,250 faces) and its build report has `dropped_chip_faces: []`. The three
dropped pieces were only in the old flat step 5 bead union. The wrapped build
does not drop anything.

## Pictures (opened and described)

- `evidence/step8b/step8b-fixed-front.png` (718 x 920 at 0.6923 mm/px): front
  view of the fixed old flat beaded solid. All 43 beads are present and the
  body is one piece; the caption reads `43 beads | 1 component | 0 dropped`.
- `evidence/step8b/step8b-fixed-3q.png` (671 x 942): three-quarter view of the
  same fixed solid, showing the beads along the opening rims and the outline.

## Files

- `docs/missions/h1-59/evidence/step8b/dropped-pieces.json`
- `docs/missions/h1-59/evidence/step8b/step8b-fixed-union.json`
- `docs/missions/h1-59/evidence/step8b/vest-step5-bead-fixed.stl` (27.8 MB)
- `docs/missions/h1-59/evidence/step8b/step8b-fixed-front.png`
- `docs/missions/h1-59/evidence/step8b/step8b-fixed-3q.png`
