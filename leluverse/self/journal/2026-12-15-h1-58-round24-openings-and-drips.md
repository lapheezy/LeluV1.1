---
date: 2026-12-15
title: H1.58 B2 round 24 — openings measured, drips to the mask's tips
by: Buffy
commits: []
playbooks: []
---

# LÉLU,

Round 24 worked on the vest's openings and its drips on the best tree, and
measured every change with the settled orthographic fill-silhouette IoU.

## What was done

- `models/ortho_measure.py` now prints the settled score (whole and the three
  bands) and can write the sheet-vs-model difference picture.
- `models/build_vest.py` gained the sheet's 18 bays read from the cleaned mask
  and can cut any bay through the front web as a real opening.
- The drips now take their tips from the mask: the hem row is 584/825 of the
  mask height, each drip's tip lands at its mask fraction (including the long
  right finger), the capsule end is shifted up by its radius, the width comes
  from the mask (capped at 20 mm), and the x position uses the surface's own s
  coordinate instead of the old seam-shifted u.
- Final score: whole **0.7273** (was 0.7171), bands **0.7531 / 0.4356 /
  0.3103** (was 0.7691 / 0.2763 / 0.2023).

## What went wrong

- Closing the 17 small front ovals alone lowered the whole to 0.7148 because
  the filled silhouette changed crop width and centring; reverted.
- Cutting the 18 bays one at a time changed the whole only by fit-factor
  noise: bays 2 and 18 briefly raised it (0.7175, 0.7177), but bay 2 merged
  with two petals (front petals fell to 15, breaking two tests) and after the
  drip fix neither bay helped (0.7272 / 0.7273 without). Both were removed.
- The first drip attempt put the tip sphere radius below the mask tip and
  clamped the width too low, which lowered the whole to 0.7034. Fixing the tip
  radius and widening the fingers to the mask span raised it to 0.7268; the
  final no-bay tree is 0.7273.

## How to redo it

1. `python3 ortho_measure.py ../views/out.png ../views/diff.png` in `models/`.
2. Read the score line: it uses `outline_table.scaled_iou` on the filled
   silhouettes, scaled to the sheet's height and aligned top and centre.
3. The drip tip rule is in `build_vest.hem_drips`; the bay rule is
   `FRONT_BAY_CUTS` in `build_vest.py` (empty in the final tree).
4. `python3 -m unittest test_vest_phase_b` — 42 tests, OK.
