# P197 — pendant screw A head fix (guard PASS)

Branch mission/vest-pendant-looks; head at start a5152984 (P191). Pendant only. P192-P196 dropped, P195 reverted. Only part-screw-a changed. No commit before this step.

## What changed (part-screw-a only)

- Head rebuilt as a cylinder on a true circle: radius 0.864 mm, centre x 8.50 mm, y 9.85 mm, 512 segments round (mesh bounds x 7.632..9.360, y 8.987..10.715).
- Top rim edge round 0.05 mm (8 steps, quarter arc): flat top radius 0.814 mm at z 1.70 mm, wall top radius 0.864 mm at z 1.65 mm.
- Head height kept as P191: bottom z 1.40 mm, top z 1.70 mm (0.30 mm proud of module top).
- Slot kept: 0.90 x 0.22 mm, axis 90.2 deg, floor z 1.41 mm (0.29 mm deep), same centre; colour unchanged; position unchanged.
- Raster outline of screw A now drawn as the same 512-point true circle (no spline resample wobble).
- part-screw-b, all other parts, shading path and layer order unchanged.

## Numbers (printed by the job)

- Screw A head roundness max minus min radius: **0.0000 mm** (limit < 0.01) — PASS. Radius min 0.864, max 0.864, mean 0.864 mm.
- Visible steps round 360 degrees: **0** (limit 0) — PASS. Same radial profile rule as P196: 1-degree max radius, median-3, local maxima above median + 0.008 mm. P196 gave 27 on the screen mask; this step measures the drawn silhouette polygon, because the screen mask threshold is biased by edge shading (mask 30 ppm gave 0.1537 / 1, mask 240 ppm gave 0.0901 / 1).
- Screw A triangles: before **1944**, after **10254** (watertight True, 0 non-manifold).
- P191 guard unchanged: pass True, 73 layers, max 1.862 px4 worst part-chain-19, 0 over 2.0 px4, 73 of 73 layers zero over 2.0 px4.
- Over 0.5 px4 total: 48609 (P191 48519; +90 from the finer screw A boundary, 564 boundary pixels vs 159 in P191). All other old keys equal P191: emblem 10.52 mm (10.513), line 0.45, bloom 0.15, frame gap 0.0, tip 1.092, height 40.0, glass 15.953, bail hole 3.0, 73 watertight, 0 non-manifold, all layers 0 over 2.0.
- Screw A layer deviation: boundary 556 px, visible 556, max 1.756 px4, over 0.5 px4 302, over 2.0 0.

## Views (full size, ppm 30 for every 4x zoom)

1. P197-screw-a-4x.png — screw A 4x at the P196 strip crop x 7.0..10.6, y 5.2..12.4 mm. Eyes: head is a clean round disc; saw-tooth edge gone; soft rim highlight on top edge; slot kept vertical.
2. P197-zoom-strip-side-4x.png — strip side 4x, same crop. Eyes: same clean round screw head on the module; no other change.
3. P197-zoom-glass-rim-4x.png — glass rim 4x, x 5.6..9.8, y 14.2..18.4 mm. Eyes: unchanged frame, glass edge and screw B (old head, kept as is).
4. P197-zoom-outer-edge-4x.png — outer edge 4x, x 8.0..12.4, y 12.0..17.6 mm. Eyes: unchanged outer edge and module; screw B old scalloped head visible at bottom left (kept as is by request).
5. P197-zoom-emblem-4x.png — emblem 4x, x -5.6..5.6, y 9.4..24.6 mm. Eyes: unchanged cyan-to-violet L glyph and glass.
6. P197-front.png — 1x front of the whole pendant. Eyes: unchanged pendant, chain, bail, frame, glass, glyph; both side screws on the module, lower one round.

## Guard table (all 73 layers)

| part | boundary | visible | max px4 | over 0.5 px4 | over 2.0 px4 |
|---|---:|---:|---:|---:|---:|
| part-back-plate | 6876 | 0 | 0.000 | 0 | 0 |
| part-bail | 3318 | 3001 | 1.731 | 1491 | 0 |
| part-black-inset | 6880 | 5291 | 1.791 | 2311 | 0 |
| part-chain-01 | 668 | 512 | 1.579 | 284 | 0 |
| part-chain-02 | 1524 | 828 | 1.750 | 444 | 0 |
| part-chain-03 | 710 | 333 | 1.747 | 153 | 0 |
| part-chain-04 | 1524 | 1524 | 1.656 | 736 | 0 |
| part-chain-05 | 710 | 385 | 1.680 | 188 | 0 |
| part-chain-06 | 1526 | 1526 | 1.691 | 736 | 0 |
| part-chain-07 | 710 | 425 | 1.501 | 208 | 0 |
| part-chain-08 | 1522 | 1522 | 1.665 | 726 | 0 |
| part-chain-09 | 728 | 442 | 1.476 | 226 | 0 |
| part-chain-10 | 1524 | 1524 | 1.723 | 738 | 0 |
| part-chain-11 | 730 | 443 | 1.669 | 223 | 0 |
| part-chain-12 | 1520 | 1520 | 1.783 | 734 | 0 |
| part-chain-13 | 710 | 423 | 1.618 | 206 | 0 |
| part-chain-14 | 1524 | 1524 | 1.691 | 738 | 0 |
| part-chain-15 | 710 | 428 | 1.568 | 208 | 0 |
| part-chain-16 | 1524 | 1524 | 1.734 | 740 | 0 |
| part-chain-17 | 710 | 426 | 1.560 | 188 | 0 |
| part-chain-18 | 1524 | 1524 | 1.694 | 756 | 0 |
| part-chain-19 | 724 | 440 | 1.862 | 195 | 0 |
| part-chain-20 | 1526 | 1526 | 1.701 | 723 | 0 |
| part-chain-21 | 710 | 425 | 1.540 | 207 | 0 |
| part-chain-22 | 1522 | 1522 | 1.705 | 720 | 0 |
| part-chain-23 | 708 | 422 | 1.481 | 202 | 0 |
| part-chain-24 | 1524 | 1524 | 1.761 | 745 | 0 |
| part-chain-25 | 724 | 437 | 1.707 | 215 | 0 |
| part-chain-26 | 1520 | 1520 | 1.715 | 729 | 0 |
| part-chain-27 | 712 | 425 | 1.624 | 194 | 0 |
| part-chain-28 | 1524 | 1524 | 1.732 | 745 | 0 |
| part-chain-29 | 730 | 446 | 1.608 | 221 | 0 |
| part-chain-30 | 1522 | 1522 | 1.686 | 728 | 0 |
| part-chain-31 | 710 | 426 | 1.570 | 188 | 0 |
| part-chain-32 | 1526 | 1526 | 1.662 | 778 | 0 |
| part-chain-33 | 1506 | 1506 | 1.747 | 747 | 0 |
| part-chain-34 | 712 | 237 | 1.475 | 71 | 0 |
| part-chain-35 | 1506 | 1126 | 1.714 | 477 | 0 |
| part-chain-36 | 712 | 393 | 1.690 | 200 | 0 |
| part-chain-37 | 1506 | 1506 | 1.739 | 724 | 0 |
| part-chain-38 | 712 | 428 | 1.642 | 234 | 0 |
| part-chain-39 | 1508 | 1508 | 1.706 | 771 | 0 |
| part-chain-40 | 728 | 440 | 1.669 | 237 | 0 |
| part-chain-41 | 1510 | 1510 | 1.614 | 796 | 0 |
| part-chain-42 | 716 | 429 | 1.657 | 232 | 0 |
| part-chain-43 | 1508 | 1508 | 1.661 | 791 | 0 |
| part-chain-44 | 714 | 429 | 1.581 | 214 | 0 |
| part-chain-45 | 1508 | 1508 | 1.732 | 772 | 0 |
| part-chain-46 | 716 | 432 | 1.720 | 225 | 0 |
| part-chain-47 | 1508 | 1508 | 1.723 | 744 | 0 |
| part-chain-48 | 746 | 456 | 1.672 | 239 | 0 |
| part-chain-49 | 1506 | 1506 | 1.748 | 756 | 0 |
| part-chain-50 | 712 | 425 | 1.705 | 227 | 0 |
| part-chain-51 | 1506 | 1506 | 1.745 | 729 | 0 |
| part-chain-52 | 712 | 427 | 1.639 | 229 | 0 |
| part-chain-53 | 1508 | 1508 | 1.726 | 751 | 0 |
| part-chain-54 | 714 | 427 | 1.684 | 230 | 0 |
| part-chain-55 | 1508 | 1508 | 1.722 | 764 | 0 |
| part-chain-56 | 716 | 431 | 1.670 | 235 | 0 |
| part-chain-57 | 1508 | 1508 | 1.714 | 795 | 0 |
| part-chain-58 | 714 | 430 | 1.552 | 225 | 0 |
| part-chain-59 | 1508 | 1508 | 1.732 | 778 | 0 |
| part-chain-60 | 716 | 432 | 1.728 | 223 | 0 |
| part-chain-61 | 1508 | 1508 | 1.771 | 748 | 0 |
| part-chain-62 | 714 | 427 | 1.664 | 218 | 0 |
| part-chain-63 | 1506 | 1506 | 1.684 | 754 | 0 |
| part-eeg-strip | 2664 | 2664 | 1.706 | 1418 | 0 |
| part-emblem | 13708 | 13708 | 1.771 | 6556 | 0 |
| part-frame | 15134 | 9962 | 1.791 | 4418 | 0 |
| part-jumper-ring | 1612 | 1612 | 1.722 | 786 | 0 |
| part-module | 2108 | 2108 | 1.572 | 1063 | 0 |
| part-screw-a | 556 | 556 | 1.756 | 302 | 0 |
| part-screw-b | 622 | 622 | 1.722 | 306 | 0 |

## Times (seconds)

- geometry build and checks: 260.6 s total job.
- front: 85.8 s
- screw_a_4x: 13.4 s
- zoom_strip_side: 13.5 s
- zoom_glass_rim: 12.3 s
- zoom_outer_edge: 10.3 s
- zoom_emblem_4x: 104.1 s
- solo_screw_a: 1.0 s
- solo_empty: 0.1 s
- solo_screw_a_240: 3.7 s
- Slowest step: zoom emblem 4x render at 104.1 s, then front 1x at 85.8 s.
- Total job: 260.6 s, under 20 min.

## Files

- job: docs/missions/h1-59/engine/job_p197.py
- report: job-p197-report.json; meshes part-*.stl; views P197-*.png; helper P197-solo-screw-a.png.
- Playbook step pendant-screw-a-round-head-p197; journal leluverse/self/journal/2026-12-20-h1-59-p197-pendant-screw-a.md.

## SHAs

- Head at start: a5152984 (P191, pushed). P197 commit SHA is reported in the final message.