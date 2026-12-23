---
date: 2026-12-15
title: H1.58 round 33 shoulder edge and guard recovery
by: Buffy
commits: pending round 33 local commit
playbooks: h1-58-cast-shoulder-sheet.json
---

Round 33 restarted from round 31 (`581db6eb`) and carried over only the
ceiling soft clamp at +0.2 mm, the right large hole at 30.6 mm, and the
1.5 mm rim bead. The front-panel top in the two shoulder spans is trimmed
below the sheet front-edge curve so stair-stepped panel cells do not stand
above that shared edge; the sheet edge curve itself is taken from the raw
panel solid, not the trimmed one, so the round-31 silhouette is kept.

Measured: outline IoU 0.9695 (round 31: 0.9695), web IoU 0.9471 (round 31:
0.9467), bays 18/18, ceiling 0 points above +0.2 mm with worst 0.200 mm,
right large hole 30.6 mm x 20.9 mm, notch metric max 0.231 mm left and
-0.097 mm right, count over 0.3 mm = 0.

Honest status: the guard numbers and the notch metric pass, but the rendered
close-ups, hole-rim view, hidden-body views and front-ortho still show large
green triangular teeth along the shoulder front edges. The notch metric does
not capture those visual teeth. Round 33 is therefore not visually clean.
