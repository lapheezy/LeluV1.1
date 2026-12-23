---
date: 2026-12-20
title: H1-59 D113 hand-set shoulders and adaptive cell inset
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# D113 — hand-set shoulders, adaptive inset

Clock start 2026-12-20T14:06:13Z. Branch `mission/vest-pendant-looks` from 90c4cac0. Vest front only.

## What was done
- Outline: mask below y=340, hand-set shoulder curve above mirrored, armhole curved into the mask contour at x=201.1. Shoulder spikes and neck dip removed.
- 32 Voronoi cells with Chaikin 4 passes; each inset as far as possible up to 11 mm keeping the hole at least 25 mm across. 8 small cells merged into nearest neighbour; 14 cells built; 10 holes remain after smoothing. Min band 5.7 mm.
- 12 mm thick, 6 mm lips, one watertight body (127,720 faces, 1 STL component), width 405.0 mm, height 308.25 mm, symmetry 0.0 mm.

## What went wrong / still missing
- Panel too short (308.25 mm): Voronoi holes at the hem cut the hem band and the drips became short stubs.
- Only 10 holes survive; bands from 6 to 30 mm; min band 5.7 mm. No hardware; flat lime colour.
