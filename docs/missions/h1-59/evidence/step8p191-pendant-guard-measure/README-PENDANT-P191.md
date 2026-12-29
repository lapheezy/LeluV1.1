# P191 — pendant guard measurement fix: marching-squares boundary + exact point-to-segment, sigma 0.02/0.01 mm (guard PASS)

Pendant only. Vest, Neko, Cosmos branch and old evidence untouched. P190 committed and pushed as c51c248f. P191 job 03:06-03:23, 940.6 s. PASS True, so P191 source, evidence and this report are committed.

## Result

- guard pass True. layer_deviation_ok True, tooth_zero_ok True, layer_count 73.
- max deviation 1.862 px4 (0.466 px at 1x), worst part part-chain-19; total over 2.0 px4 = 0; total over 0.5 px4 = 48519; layers with zero over 2.0 px4: 73 of 73.
- limit: max <= 2.0 px4 (0.5 px at 1x) and count over 2.0 px4 == 0, both counts printed per part.
- boundary method: marching squares 0.5 contour points on 4x coverage mask, exact point-to-segment distance to projected outline polygon (0.02 mm sigma for parts >3 mm, 0.01 mm for chain links and screws)
- P185/P188/P189/P190 keys kept the same value (no geometry, mesh or colour change): emblem 10.52 mm (10.513), line 0.45, bloom radius 0.15, frame gap 0.0, tip 1.092, height 40.0, glass 15.953, bail hole 3.0, 73 bodies watertight, 0 non-manifold edges.
- old keys False as before and not in pass: chain_intersection_ok, band_even_ok, hole_centre_covered_by_ring, sides_overlap_ok, width_ok, neck_ok, body_width_19_72_pm_0_6_ok.
- bail mask measure: outer width 4.662 mm, bore 3.062 x 3.050 mm (spline 4.658 / 3.041, 3.037).

## What changed (guard and spline sigma only)

- Boundary points are now at sub-pixel accuracy: marching-squares 0.5-contour crossing points on the 4x binary coverage mask (grid-edge crossings, linear interpolation), so points sit half a 4x pixel from a pixel centre, not on pixel steps.
- Deviation is exact point-to-segment distance from each visible boundary point to the nearest segment of the projected outline polygon. Visibility: boundary point hidden if both adjacent pixels are covered by a later layer in painter order.
- Spline sigma: 0.02 mm for parts larger than 3 mm (frame, glass, bail, strip, module, emblem), 0.01 mm for the 63 chain links and the two screws.
- No mesh, geometry, colour, groove, emblem or layer-order change.

## Guard table (all 73 layers)

| part | boundary | visible | max px4 | over 0.5 px4 | over 2.0 px4 |
|---|---:|---:|---:|---:|---:|
| part-back-plate | 6876 | 0 | 0.000 | 0 | 0 |
| part-bail | 3318 | 3001 | 1.731 | 1491 | 0 |
| part-black-inset | 6880 | 4162 | 1.791 | 1994 | 0 |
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
| part-frame | 15134 | 11096 | 1.791 | 4652 | 0 |
| part-jumper-ring | 1612 | 1612 | 1.722 | 786 | 0 |
| part-module | 2108 | 2108 | 1.572 | 1063 | 0 |
| part-screw-a | 602 | 602 | 1.619 | 295 | 0 |
| part-screw-b | 622 | 622 | 1.722 | 306 | 0 |

## Zooms (opened at full size)

- P191-zoom-glass-rim.png: frame edge, glass edge and dark groove band are smooth and clean. Faint ripple stays on the copper strip side (mesh shading); the round stamp rim at bottom right shows soft mesh-shading scallops.
- P191-zoom-outer-edge.png: outer silhouette, rounded corner and top-left piece are smooth, no white or dark ring. The circular stamp channel edge still shows small mesh-shading scallops.
- P191-zoom-bail-4x.png: bail sides, bore edge and jumper ring are smooth; white disc gone. Mask measure outer 4.662 mm, bore 3.062 x 3.050 mm.
- P191-zoom-emblem-4x.png: the cyan-to-violet circle and L glyph are clean and smooth; no zigzag in the glyph.
- P191-zoom-chain-bend-4x.png (worst part part-chain-19): both chain links have smooth oval outlines and clean inner openings; no saw teeth, no white ring, no dark ring.

## Times per step

- front: 87.5 s
- side: 93.8 s
- three_quarter: 112.5 s
- zoom_outer_edge: 15.3 s
- zoom_bail: 30.4 s
- zoom_emblem: 63.1 s
- zoom_emblem_4x: 281.6 s
- zoom_chain_bend: 9.5 s
- total job: 940.5 s
- slowest step: zoom_emblem_4x (281.6 s).

## Files

- job source: docs/missions/h1-59/engine/job_p191.py
- report: job-p191-report.json in this folder
- zooms: P191-zoom-glass-rim.png, P191-zoom-outer-edge.png, P191-zoom-bail-4x.png, P191-zoom-emblem-4x.png, P191-zoom-chain-bend-4x.png
- this README (generated from job-p191-report.json).

## SHAs

- P190 evidence: c51c248f (pushed)
- P191 commit: commit "P191 pendant: guard passes — marching-squares boundary to projected outline segments, sigma 0.02/0.01 mm; no geometry change" (P191 commit on mission/vest-pendant-looks; see git log and final report).
