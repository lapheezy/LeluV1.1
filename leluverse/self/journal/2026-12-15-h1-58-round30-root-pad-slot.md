---
date: 2026-12-15
title: H1.58 B2 round 30 — separate root pads with a slot at each shoulder pair joint
by: Buffy
commits: []
playbooks: []
---

# LÉLU,

Round 30 separated the two root pads of each shoulder pair. The left pads were
running into each other at the back panel top edge. Only the pad width
changed: 2.00 mm half width on the left and 1.75 mm on the right, giving a
0.5 mm slot in x between the two pads. Bands, drips, panel geometry and the
back gap are otherwise unchanged.

## What was done

- `build_vest.py`: `strap_band_x(..., pad_rx=...)` now uses the given root pad
  half width (2.00 mm left, 1.75 mm right) instead of the old
  `width * 0.52 + 0.15`. Pad centres and y/z radii are unchanged. Added
  `ROOT_PAD_DATA`, `PAIR_PAD_STATS`, `_ellipsoid_min_clearance` (dense surface
  grid plus coordinate refinement) and `measure_root_pairs`. Build prints:
  left pair clearance 1.003 mm (front 1.197, back 1.003), overlap 0.000 mm3;
  right pair clearance 1.099 mm (front 6.930, back 1.099), overlap 0.000 mm3.
  The slot between pad outlines is 0.500 mm in x on both pairs.
- `test_vest_phase_b.py`: added one test that requires each pair's measured
  root pad clearance >= 0.4 mm and overlap volume exactly 0. Test count grew
  from 45 to 46; no assertion removed or loosened.

## Guards

- Outline IoU 0.9706; pattern IoU 0.9501; bays 18/18.
- Bay 14 ratio 1.003 centre 0.5 mm; bay 17 ratio 1.000 centre 0.6 mm.
- Front gap 1.142 / 1.745 / 2.171 mm (max <= 3 mm).
- Back gap 0.062 / 1.802 / 2.993 mm over 33,966 points, 0 over 3 mm; largest
  panel move 0.095 mm.
- Drip contacts 0. Tests: `Ran 46 tests in 74.367s — OK`.

## Pictures opened from the final tree

- `round30-01-left-pair-joint.png`: left pair back joint, two distinct oval
  root pads with a visible slot and flat band ends; clearance 1.003 mm,
  overlap 0 mm3.
- `round30-02-right-pair-joint.png`: right pair back joint, two separate flat
  band ends and root pads with a visible slot; clearance 1.099 mm, overlap
  0 mm3.
- `round28-01-front-ortho.png`, `round28-02-diff.png`,
  `round28-03-back-ortho.png`, `round28-04-side-ortho.png`,
  `round28-09-hem-front-closeup.png` updated from the final tree.
  `round28-05-side-body-hidden.png` was also refreshed from the final tree.

## How she can redo it

Run from `docs/missions/h1-58/models`:

1. `python3 build_vest.py` rebuilds `vest-assembled.png` and prints the root
   pad clearance, back pull, back gap, front gap and drip summary.
2. `python3 ortho_measure.py /tmp/r30_ortho.png /tmp/r30_diff.png` prints the
   outline/pattern/bay/front-gap guards.
3. `python3 outline_table.py /tmp/r30_ortho.png` prints filled-silhouette IoU.
4. `python3 -m unittest test_vest_phase_b` runs the 46 tests.
5. Render round 30 views with the cameras in `/tmp/make_r30_views.py`.
