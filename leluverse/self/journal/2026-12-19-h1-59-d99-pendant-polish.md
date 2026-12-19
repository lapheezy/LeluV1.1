---
date: 2026-12-19
title: H1-59 D99 polished copper EEG pendant
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# D99 — pendant polish against the photo

Clock start 2026-12-19T23:43:14Z. Branch mission/vest-pendant-looks from b8e88dc6. Pendant only; vest untouched.

## What was done
- Rebuilt chain as 10 interlocked oval links in two strands linked to bail; fixed bail to thick oval strap loop with separate jumper ring.
- Narrowed left strip to 4.2 mm; fixed engraving mask bug (white text mask needed for alpha blend) so EEG SENSOR shows.
- Chamfered right module with Boolean USB-C pocket on outer side and two tiny fasteners.
- Raised copper bevel rim unioned into frame; dark crevice line around glass; brighter satin copper.
- Emblem gradient fixed cyan apex to violet base, centred in glass.
- Side view projection fixed to true edge-on [z,y] with depth along x.

## Checks
- 22 declared bodies, all watertight, volume valid, 0 boundary/non-manifold/zero-area; STL reload 22 components all watertight.
- Bail bore ray clear; chain linked overlap true; all pictures opened and inspected.

## What went wrong / still missing
- First run had unused pocket_cut line mixing mesh and polygon; second has streak gm indexing bug; fixed both quickly.
- Look gaps: copper uniform/bright not dark patina; leaf outline vs faceted shoulders; flat oval links vs wire links; bail not flat strap; hardware details simple; back plain.
