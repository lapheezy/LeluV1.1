# P198 — pendant screw B head fix (guard PASS)

Branch mission/vest-pendant-looks; head at start 5d1a93f7 (P197, pushed). Pendant only. Only part-screw-b changed; part-screw-a, all other parts, shading path, layer order and outlines untouched.

## Numbers (printed by the job)

### Screw B head as it was (before, old coarse polygon)

- radius mean: **0.8393 mm** (min 0.7324, max 0.9131 mm)
- roundness max minus min radius: **0.1806 mm**
- steps round 360 degrees: **17**
- triangles before: **1956**
### Screw B head after rebuild

- cylinder on a true circle, radius **0.8393 mm** (same mean radius as before), 512 segments, 0.05 mm round on top rim; centre x 8.48, y 14.25 mm; height kept z 1.40 to 1.70 mm; slot, colour and position kept.
- roundness max minus min radius: **0.0000 mm** (limit < 0.01) — PASS. Radius min/mean/max 0.8393 mm.
- steps round 360 degrees: **0** (limit 0) — PASS.
- triangles after: **10254** (watertight True, 0 non-manifold).
- Rule: drawn silhouette polygon of the screw head, radial 1-degree max profile, median-3, local maxima above median + 0.008 mm (same rule P197 used for screw A). Before = old mesh union loop, after = new 512-point circle loop.

## P191 guard (unchanged)

- **pass True**. 73 layers, max 1.862 px4 (0.466 px at 1x), worst part-chain-19, **0 over 2.0 px4**, 73 of 73 layers zero over 2.0 px4.
- 73 bodies watertight True, **0 non-manifold edges**.
- Old keys equal P191: emblem 10.52 mm (10.520), line 0.45, bloom 0.15, frame gap 0.0, tip 1.092, height 40.0, glass 15.953, bail hole 3.0.
- Pixels over 0.5 px4 total: 48667 (P191 48519; P197 48609; +58 from finer screw B boundary, 540 boundary pixels). No key over 2.0 px4.
- Screw A layer: boundary 556, visible 556, max 1.756 px4, over 2.0 0. Screw B layer: boundary 540, visible 540, max 1.758 px4, over 2.0 0.

## Views (full size, ppm 30 for every 4x zoom)

1. P198-screw-b-4x.png — screw B 4x at the P197 outer-edge crop x 8.0..12.4, y 12.0..17.6 mm. Eyes: head is a clean round disc; saw teeth gone; soft rim highlight; slot kept; module corner unchanged.
2. P198-screw-a-4x.png — screw A 4x at the P197 strip crop x 7.0..10.6, y 5.2..12.4 mm. Eyes: round head as P197, not moved.
3. P198-zoom-strip-side-4x.png — strip side 4x, same strip crop. Eyes: screw A round and unchanged; no other change.
4. P198-zoom-glass-rim-4x.png — glass rim 4x, x 5.6..9.8, y 14.2..18.4 mm. Eyes: glass edge and frame unchanged; corner near screw B clean.
5. P198-zoom-outer-edge-4x.png — outer edge 4x, x 8.0..12.4, y 12.0..17.6 mm. Eyes: outer edge unchanged; screw B round at bottom, saw teeth gone.
6. P198-zoom-emblem-4x.png — emblem 4x, x -5.6..5.6, y 9.4..24.6 mm. Eyes: unchanged cyan-to-violet L glyph and glass.
7. P198-front.png — 1x front of the whole pendant. Eyes: unchanged pendant, chain, bail, frame, glass, glyph; both side screws on the module now round.

## Guard table (all 73 layers)

| part | boundary | visible | max px4 | over 0.5 px4 | over 2.0 px4 |
|---|---:|---:|---:|---:|---:|
| part-back-plate | 6876 | 0 | 0.000 | 0 | 0 |
| part-bail | 3318 | 3001 | 1.731 | 1491 | 0 |
| part-black-inset | 6880 | 4162 | 1.791 | 1994 | 0 |
| part-chain-01 | 668 | 512 | 1.579 | 284 | 0 |
| part-chain-02 | 1524 | 1524 | 1.750 | 761 | 0 |
| part-chain-03 | 710 | 240 | 1.747 | 145 | 0 |
| part-chain-04 | 1524 | 1139 | 1.656 | 662 | 0 |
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
| part-chain-33 | 1506 | 726 | 1.737 | 332 | 0 |
| part-chain-34 | 712 | 330 | 1.626 | 146 | 0 |
| part-chain-35 | 1506 | 1506 | 1.774 | 751 | 0 |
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
| part-frame | 15134 | 11096 | 1.791 | 4652 | 0 |
| part-jumper-ring | 1612 | 1612 | 1.722 | 786 | 0 |
| part-module | 2108 | 2108 | 1.572 | 1063 | 0 |
| part-screw-a | 556 | 556 | 1.756 | 302 | 0 |
| part-screw-b | 540 | 540 | 1.758 | 278 | 0 |

## Times (seconds)

- front: 86.7 s
- screw_b_4x: 10.8 s
- screw_a_4x: 13.4 s
- zoom_strip_side: 13.4 s
- zoom_glass_rim: 12.8 s
- zoom_outer_edge: 11.0 s
- zoom_emblem_4x: 104.3 s
- solo_screw_b: 0.8 s
- Slowest step: zoom emblem 4x render at 104.3 s, then front 1x at 86.7 s.
- Total job: 268.4 s, under 20 min.

## Files

- job: docs/missions/h1-59/engine/job_p198.py
- report: job-p198-report.json; meshes part-*.stl; views P198-*.png; helper P198-solo-screw-b.png.
- Playbook step pendant-screw-b-round-head-p198; journal leluverse/self/journal/2026-12-20-h1-59-p198-pendant-screw-b.md.

## SHAs

- Head at start: 5d1a93f7 (P197, pushed). P198 commit SHA is in the final message.