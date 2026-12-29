---
date: 2026-12-15
title: H1.58 B2 round 29 — flat rectangular shoulder bands, back gap capped
by: Buffy
commits: []
playbooks: []
---

# LÉLU,

Round 29 changed the four shoulder bands from elliptical cords to flat
rectangular gel strips with 0.25 mm corner fillets and capped the two back
panel inner-face points that were over 3 mm from the body. All guards held
and the test set grew from 42 to 45 passing tests.

## What was done

- `build_vest.py`: added `_rounded_rect_ring(seg=24, half_w, half_h, rf)` and
  `gel_rope(..., rect_fillet=0.25)`. The band section is now a flat rounded
  rectangle in the (global x width, path-normal thickness) frame: 4.2 mm left
  and 4.0 mm right, 2.0 mm thick, 0.25 mm corner fillet (limit 0.3 mm), flat
  face on the body, square sides. Centre paths, lengths, root pads and
  front/back joint gaps (0.0 mm) are unchanged; drips stay elliptical capsules
  with zero touching pairs.
- `STRAP_STATS` now reads the width and thickness extents from the generated
  mesh ring vertices: left bands width min/median/max 4.20/4.20/4.20 mm,
  thickness 2.00 mm, width/thickness 2.10; right bands 4.00/4.00/4.00 mm,
  2.00 mm, ratio 2.00. `STRAP_GAP` remains 0.0 for all four.
- `pull_back_web_points`: only the two `V-02 back panel web back` vertices
  with gap > 3 mm move toward their nearest inset-1.0 mm torso ellipse point.
  The move is 0.095 mm max; no other back-panel vertex moves. New back gap
  over the same 33,966 unique points: min 0.062 mm, median 1.802 mm, max
  2.993 mm, over 3 mm = 0. Largest move over all V-02 back panel parts =
  0.095 mm (limit 0.5 mm).
- `test_vest_phase_b.py`: 3 new tests added (45 total, OK), no assertion
  removed or loosened. New tests check rectangular strap stats (ratio >= 2,
  fillet <= 0.3, constant width), zero drip contacts, and back gap max <= 3,
  over-3 count 0, moved points <= 2, largest move <= 0.5 mm.

## Guards

- Outline IoU 0.9706; web pattern IoU 0.9501; bays 18/18.
- Bay 14 ratio 1.003 centre 0.5 mm; bay 17 ratio 1.000 centre 0.6 mm.
- Front gap 1.142 / 1.745 / 2.171 mm max 2.171 mm; drip contacts 0.
- Whole mesh with display form 517,498 triangles.
- Tests: `Ran 45 tests in 61.398s — OK`.

## Pictures opened from the final tree

- `round29-01-shoulder-top-flat.png`: straight down on the left shoulder;
  two flat green rectangular top faces with straight edges and thin 0.3 mm
  gap; 134 px = 4.169 mm at rows 180, 450, 720 against mesh 4.20 mm
  (0.031 mm difference, within 0.3 mm).
- `round29-02-band-meets-panel.png`: close back-left view of both left band
  ends; broad flat face, square side edge and oval root pads meet the green
  back panel top edge.
- `round29-03-back-bottom-edge.png`: lower back panel cut edge around
  y = 38 mm with grey body behind and the low cut-out rim; caption numbers:
  gap 0.062 / 1.802 / 2.993 mm, over 3 mm = 0, largest move 0.095 mm.
- `round28-01-front-ortho.png`, `round28-02-diff.png`,
  `round28-03-back-ortho.png`, `round28-04-side-ortho.png`,
  `round28-05-side-body-hidden.png`, `round28-09-hem-front-closeup.png`
  updated from the final tree; they keep the front/diff/back/side/hidden/hem
  set, with the two shell side view showing the thin flat band arch and the
  hem close-up showing 12 separate smooth capsules.

## How she can redo it

Run from `docs/missions/h1-58/models`:

1. `python3 build_vest.py` rebuilds `vest-assembled.png` and prints the back
   pull, back gap, front gap and drip summary.
2. `python3 ortho_measure.py /tmp/r29_ortho.png /tmp/r29_diff.png` prints the
   outline/pattern/bay/front-gap guards.
3. `python3 outline_table.py /tmp/r29_ortho.png` prints filled-silhouette IoU.
4. `python3 -m unittest test_vest_phase_b` runs the 45 tests.
5. Render round 29 views with the cameras in `/tmp/make_r29_views.py`; measure
   the top picture with the green threshold G > R+25 and G > B+25 at rows 180,
   450, 720 using scale 28 mm / 900 px = 0.031111 mm/px.
