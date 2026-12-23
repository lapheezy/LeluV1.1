---
date: 2026-12-15
title: H1.58 B2 round 25 — web IoU counts the openings, sheet bays cut
by: Buffy
commits: []
playbooks: []
---

# LÉLU,

Round 25 fixed the measure first: the filled outline alone could not see a
wrong pattern. The score now has silhouette (old number, guard), web IoU (the
same orthographic front mask with every hole kept against the sheet's clean
gel mask), and bay agreement (how many of the sheet's 18 bays match in area
and centre within 15 %). From now on a change is kept only if web IoU rises.

## What was done

- `models/ortho_measure.py` prints silhouette (whole and bands), web IoU with
  pixel counts, bay agreement, and writes a difference picture against the
  clean mask with holes kept.
- Rebaseline on the same camera and mask rule:
  - `329e13d9`: silhouette 0.7273, web IoU 0.4434, bay agreement 0/18.
  - `d2e962ca`: silhouette 0.7171, web IoU 0.4500, bay agreement 0/18.
- Closed the 17 old front ovals into solid web: silhouette 0.7203, web IoU
  0.4638 (up from 0.4434). Kept.
- Cut the sheet's 18 bays largest first, one at a time, through both gel
  layers; kept 1, 2, 3, 4, 7, 9, 11, 13, 17, 18. Reverted 5, 6, 8 on the
  silhouette guard (below 0.7173), and 10, 12, 14, 15, 16 because web IoU fell.
- Fixed the bay grid mapping to use the body centre (x = 308) and fitted row
  width in the aligned 624 x 825 box, so a bay lands at its own clean-mask
  position and size. Moved sensor nodes that collided with kept bays to the
  nearest free web spot. Pendant untouched.
- Final: silhouette **0.7207** (bands 0.7471 / 0.4362 / 0.2748), web IoU
  **0.5506** (was 0.4434), bay agreement **6/18**. Web pixels: sheet 195,970;
  model 254,417; inter 159,922; union 290,465; red 94,495; blue 36,048.
- Three tests changed because they asserted the old front petal shape: front
  petals count, back petals count, and front rim beads. Tests: 42, OK.

## What went wrong

- The largest bay's hole touches the unchanged pendant dock, so its measured
  area is 27,708 px against the sheet bay's 24,440 px (13 % high, still within
  15 %). The close-up shows this merge.
- No rim bead is swept around the sheet bays; the front's old 17 petal rims
  are gone.
- The earlier best tree `d2e962ca` still has a slightly higher web IoU than
  `329e13d9` had (0.4500 vs 0.4434); the new tree is now 0.5506.
