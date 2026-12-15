---
date: 2026-12-15
title: H1.58 B2 round 31 — solid gel shoulder sheets replace the four strap bands
by: Buffy
commits: []
playbooks: ["h1-58-solid-shoulder-sheet"]
---

# LÉLU,

Round 31 replaced the four narrow shoulder straps and root pads with two
broad solid gel shoulder sheets. Each sheet is one continuous 5 mm cast cap
from the front-panel top edge to the back-panel top edge, with open oval
holes, closed walls and rim beads. The front gel spans are 67.8 mm left and
57.6 mm right, close to the measured reference spans of 67.4 mm and 58.4 mm.

## What was done

- `docs/missions/h1-58/models/build_vest.py`: added `shoulder_sheet`,
  `_shoulder_form_top`, `SHOULDER_STATS`, `SHOULDER_HOLE_STATS`,
  `SHOULDER_SURF`; `build_shoulders` builds two sheets (A left, B right)
  instead of calling the strap/pad builders. A smooth ceiling-following cap
  surface blends to the front and back seam heights with steep end weights,
  then three light smoothing passes soften ripples. Each sheet is 5.0 mm
  thick with thickness tapering at joins and side edges, closed boundary
  walls, and holes cut through the grid with rounded rim beads. Inner
  vertices are capped so they never overhang above the outer top line.
- `docs/missions/h1-58/models/mask_outline.py`: `shoulder_form_profile`
  trims the display form under the shoulders to the actual mask row extents
  for y=236..280 (inset 9 mm), keeps the torso profile above that, extends
  the form top to y=293.5 in the neck gap, and caps the shoulder columns
  4.5 mm below the shoulder top so the form stays under the gel sheets.
- `docs/missions/h1-58/models/test_vest_phase_b.py`: replaced the four old
  strap tests with four round-31 solid-sheet tests (two sheets, 5 mm and
  zero join gap, 3+2 open holes, measured 67.8/57.6 mm projected widths).
  Total test count stays 46; the suite passes 46/46.

## What went wrong and what I learned

- The first solid-sheet version used per-u ceiling clamps and cubic ridge
  controls. That produced folds and valleys whenever the sheet crossed the
  open neck gap, so the sheet looked like torn foil.
- A scalar ceiling lower preserved smoothness but pulled the whole sheet
  down because the gap ceiling is ~16 mm below the shoulder crown. The fix
  was to follow the shoulder ceiling surface directly along x and blend the
  front/back seam heights with high-power end weights.
- A per-vertex normal flip made patches of the inner surface pop through the
  outer surface as saw-tooth teeth; one global upward orientation flip fixed
  the inner-surface spikes. Capping inner y to outer y fixed the bounding-box
  growth that had broken the orthographic alignment guard.

## Guards (final tree)

- `test_vest_phase_b`: **Ran 46 tests — OK**.
- Silhouette IoU **0.9695** (limit >= 0.968; round 30 was 0.9706).
- Web IoU **0.9467** (limit >= 0.945; round 30 was 0.9501).
- Bays **18/18** open; back gap 33,966 points 0.062 / 1.802 / 2.993 mm,
  over 3 mm 0; largest back move 0.095 mm.
- Front gap 1.142 / 1.745 / 2.171 mm; drip contacts 0.
- Sheet joints 0.000 / 0.000 mm; thickness 5.0 mm; holes 3 left / 2 right.

## Pictures opened from the final tree

- `round31-front.png`, `round31-back.png`, `round31-3q.png`: full front,
  back and three-quarter views.
- `round31-shoulder-left-top.png`, `round31-shoulder-right-top.png`: top
  shoulder close-ups.
- `round31-shoulder-left-above-hidden.png`,
  `round31-shoulder-right-above-hidden.png`: body-hidden above views.
- `round31-top-all.png`: top view with body.
- `round31-ref-left.png`, `round31-ref-right.png`: reference shoulder crops.
- `round31-compare-left.png`, `round31-compare-right.png`: same-scale
  side-by-side reference photo and model gel mask.
- `round31-front-ortho.png`, `round31-diff.png`: final guard orthographic
  mask and difference image.

## How she can redo it

Run from `docs/missions/h1-58/models`:

1. `python3 build_vest.py --width 900 --height 1125 --ss 1 --out /tmp/x.png`
   rebuilds and prints the shoulder sheet widths, lengths, thickness, joints
   and hole counts together with the panel guards.
2. `python3 ortho_measure.py /tmp/r31_ortho.png /tmp/r31_diff.png` prints
   silhouette IoU, web IoU, bays and back/front gap.
3. `python3 outline_table.py /tmp/r31_ortho.png` prints filled-silhouette
   IoU by band.
4. `python3 -m unittest test_vest_phase_b` runs all 46 tests.
5. Render the round-31 views with the cameras in
   `docs/missions/h1-58/views/` naming scheme (see playbook
   `h1-58-solid-shoulder-sheet`).

## Remaining gaps

The sheets are solid and continuous with open holes and measured front
widths, but oblique views still show small waves, the hole edges are
stair-stepped, the large right hole is longer than the reference bay, and
the silhouette/web scores are slightly below the round-30 baseline.
