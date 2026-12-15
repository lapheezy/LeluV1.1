---
date: 2026-12-15
title: H1.58 B2 round 26 — clean-mask outline front and all 18 bays
by: Buffy
commits: []
playbooks: []
---

# LÉLU,

Round 26 replaced the front outer edge with the clean mask's own outline and
cut all 18 sheet bays through it. The front silhouette now follows the sheet
instead of the old generated web, and the web score nearly doubles.

## What was done

- Task 1, batch on the round 25 tree: all 18 bays gave web IoU 0.5511,
  silhouette 0.6722, bay agreement 6/18. Greedy removal raised web IoU only
  for bays 10, 12, 14, 15, 16 (0.5511 -> 0.5689); the 13-bay batch still had
  silhouette 0.6761, below the 0.7107 guard, so it was not kept.
- Task 2: `models/mask_outline.py` traces the clean mask's outer contour
  (6258 raw points, simplified to 310 points), wraps it on the torso at one
  mask scale (412/825 mm per px), builds a 1.5 mm thick curved front panel
  with walls on every cut edge, and pierces all 18 clean-mask bays. The
  separate back panel, straps and drip capsules are trimmed to the clean gel
  mask so they do not fill a bay or stick outside the sheet edge. Pendant
  untouched, copper bezel unchanged.
- After build and fit: 105,942 panel points, 0 behind the body, 0 at z <= 0,
  minimum z 47.115 mm.
- Final kept tree: silhouette 0.9688 (0.9756 / 0.8907 / 0.8624), web IoU
  0.9358 (was 0.5506), bay agreement 16/18. Web pixels: sheet 195,970; model
  205,208; inter 193,934; union 207,244; red 11,274; blue 2,036. Removing bay
  14 or bay 17 alone lowered web IoU, so all 18 bays stay.
- Bay table: every bay has centre offset <= 2.0 mm (bay 8); no bay is in the
  wrong place now. Bays 14 and 17 miss only the area tolerance: bay 14 ratio
  0.768 at 1.0 mm, bay 17 ratio 1.190 at 0.8 mm.
- Three changed tests reviewed and given tolerance claims from the sheet or
  brief: front petals -> no old cells plus 16-19 sheet bays; back petals ->
  8-12 after through-cuts; bead -> front <=2 old rim beads, back
  abs(beads-cells) <= 1. Tests: 42, OK.

## What went wrong

- The trimmed back/strap gel still leaves a thin red rim (11,274 px) along
  parts of the outline, bay edges, drip tips and the pendant dock.
- Bay 17 is a very small opening (232 px), and a 2 px grid quantises it to
  276 px (19 % too large); bay 14 is partly nibbled to 1163 px (23 % too
  small). Both centres are within 1 mm.
- The old task 1 batch failed the silhouette guard because the old front web
  still shaped the edge; the new outline fixes that edge, so all 18 bays are
  kept in the final tree.
