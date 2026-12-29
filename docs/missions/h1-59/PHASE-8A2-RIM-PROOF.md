# H1.59 Phase 8A2 — rim proof (teeth numbers and 1:1 close-ups)

Heru challenged the claim that the fine lines on the step 8a cut rims were
only render shading: from the rear three-quarter picture the opening rims
looked saw-toothed. This piece runs the teeth detector on the actual step 8a
solid (`evidence/step8a/vest-step8a-wrapped-back.stl`) and renders three
close-ups at 1:1 (1 px = 1 mm) with a 20 mm scale bar.

## Result from the numbers

**The back opening rims ARE stepped. Heru was right.** The shoulder top edge,
the hem edge and the five shoulder-hole rims are smooth.

The detector uses the same rule as `mesh_worker.op_ragged_edge`: fit a smooth
curve, take residual = rim minus fit, report max `|residual|`, max
sample-to-sample step along the rim, and count reversals of residual steps
larger than `0.15 / 4 = 0.0375 mm`.

| rim set | max deviation mm | max step mm | reversals | verdict |
| --- | --- | --- | --- | --- |
| back opening rims (14) | **27.35** | **27.57** | **614 total** (worst cell 4: **111**) | **STEPPED** |
| shoulder top edges | 0.0348 | 0.0348 | 0 | SMOOTH |
| hem edge | 0.0318 | 0.0318 | 0 | SMOOTH |
| shoulder-hole rims (5) | 0.0327 (max step) | 0.0327 | 0 | SMOOTH |

Back opening per-rim numbers (smooth ellipse fit to the real mesh rim edges;
the measured rim is the mesh edge set where the hole wall meets the outer
back skin):

| cell | rim verts | max deviation mm | max step mm | reversals |
| --- | --- | --- | --- | --- |
| 1 | 283 | 27.3514 | 27.5732 | 56 |
| 2 | 227 | 15.7328 | 20.1053 | 32 |
| 3 | 196 | 6.2423 | 4.7421 | 25 |
| 4 | 290 | 7.0496 | 5.7662 | 111 |
| 5 | 293 | 4.9444 | 5.1913 | 78 |
| 6 | 202 | 2.9183 | 2.1264 | 29 |
| 7 | 176 | 3.1787 | 5.8442 | 28 |
| 8 | 253 | 4.8938 | 7.3283 | 83 |
| 9 | 188 | 6.4515 | 4.7656 | 27 |
| 10 | 202 | 7.5447 | 5.4697 | 26 |
| 11 | 175 | 5.5219 | 3.9694 | 22 |
| 12 | 225 | 4.4758 | 5.1248 | 52 |
| 13 | 149 | 4.2857 | 5.7706 | 11 |
| 14 | 146 | 4.6101 | 7.4749 | 34 |

All 14 are far above the gate limit (0.15 mm, 0 reversals). The values are
actual geometry, not shading: they are measured on the STL rim edges.

## Cause found

`back_cutters_wrapped()` maps each round-33 panel vertex through
`profile["body_lo"]` / `profile["body_hi"]` (the real body-row edges). Those
row edges jump between adjacent heights because the row interval selection
drops or keeps thin side strands. Examples from `step8a2-rim-teeth.json`:
a 39.83 mm jump at z 261.05–261.55 mm and a 55.68 mm jump at z 386.05–386.55
mm; the global largest jump is 318.22 mm. Interpolating these values per
cutter vertex shears the cutter polygons into long chords (up to ~35 mm on
cell 1). Those chords are real saw-toothed rims in the solid.

Not fixed in this proof piece. The fix is to smooth `body_lo` / `body_hi`
(and the derived arc mapping) along z before placing cutters, then rebuild
step 8a and re-measure. This proof piece only answers the question.

## 1:1 close-up renders

All three are 1 px = 1 mm orthographic renders of the step 8a solid, cropped
around the feature, with a 20 mm scale bar and the measured numbers printed
on the image.

- `evidence/step8a2/step8a2-back-opening-rim-closeup.png`: back view of
  opening 2 (central back opening). The hole boundary is a jagged polygon with
  large straight chords; the image prints `max step 20.11 mm | 32 reversals`.
- `evidence/step8a2/step8a2-shoulder-edge-closeup.png`: front view of the
  left shoulder top edge. The cut edge is a clean smooth curve; prints
  `max dev 0.035 mm | 0 reversals`.
- `evidence/step8a2/step8a2-hem-edge-closeup.png`: front view of the bottom
  hem edge (the visible hem pieces). The cut edge is smooth; prints
  `max dev 0.032 mm | 0 reversals`.

The pictures were opened and described. The back-opening picture shows the
jagged outline directly; the shoulder and hem pictures show smooth rims.

## Files

- `docs/missions/h1-58/models/prove_step8a_rims.py` — repeatable detector and
  close-up renderer.
- `docs/missions/h1-59/evidence/step8a2/step8a2-rim-teeth.json` — full numbers,
  per-rim table and cause measurements.
- `docs/missions/h1-59/evidence/step8a2/step8a2-back-opening-rim-closeup.png`
- `docs/missions/h1-59/evidence/step8a2/step8a2-shoulder-edge-closeup.png`
- `docs/missions/h1-59/evidence/step8a2/step8a2-hem-edge-closeup.png`

Run:
`.lelu-engineering/shared/venv/bin/python docs/missions/h1-58/models/prove_step8a_rims.py`
