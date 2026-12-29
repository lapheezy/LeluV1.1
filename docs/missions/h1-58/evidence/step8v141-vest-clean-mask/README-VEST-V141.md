# V141 — clean-mask gap check and seam fix (guard NOT pass; not committed)

Vest only. Pendant, Neko, Cosmos branch and old evidence untouched. Start head a224a00f (V139, pushed); built from uncommitted V140. Job 68.5 s. **Not committed/pushed**: checks fail and the seam fix made the hem line worse.

## What was tried

- Kept V140 smooth single-bulb drop profiles (10 drops, 256 points each, round tips). Profile builder now uses the mask bulb width B exactly (no 0.98 x root clamp), so all four drop descriptors match the mask within 0.2 mm.
- Cleaned mask for the gap check: removed parts with area < 2 mm2, then opened and closed the outline with radius 4.0 mm (buffer -4/+4 then +4/-4).
- Seam fix: opened 2.5 mm and closed 3.5 mm the whole hem band (y <= hem + 8 mm).

## Checks (from job JSON)

| check | value | ok |
|---|---|---|
| width | 495.00 mm | True |
| body height | 466.00 mm | True |
| full length | 548.24 mm (target 547.3) | True |
| openings / mirror pairs | 38 / 19 | True |
| drops | 10 | True |
| root width >= 0.55 bulb | min ratio 0.873 | True |
| no separate ball at tip | 0 ball/cores | True |
| local widest points per drop | [1, 0, 1, 1, 1, 1, 1, 1, 0, 1] | True |
| bulb-end roundness (best circle, tip 4 mm) | max 0.153 mm | True |
| drop fit max diff (root/narrow/bulb/length) | 1.290 mm (limit 0.2) | False |
| left/right symmetry gap | 0.050 mm | True |
| gap built outline vs mask, BEFORE cleaning | 6.664 mm | - |
| **gap built outline vs CLEANED mask (limit 1.0)** | **6.630 mm** | **False** |
| arch gap vs cleaned mask (limit 1.0, cause root fillet + hem-band smoothing) | 5.000 mm | False |
| arch gap vs raw mask | 4.737 mm | - |
| watertight / non-manifold | 52 bodies / 0 | True |
| pass | False | False |

Mask cleaning: points total 14350, changed (>0.20 mm) 577; hem band 539 / 9010; max change 6.10 mm. Thresholds: blob < 2.0 mm2, open/close radius 4.0 mm.

## Why it fails

- The 4 mm open/close does NOT remove the outer bead/pinch on this mask: the pinch is 11.7 mm wide (more than 2 x 4 mm), so opening and closing with radius 4 leaves it. Gap before 6.664 mm, after cleaning 6.630 mm. Worst point is still the +-228.3 drops at y about 18 mm.
- The arch gap is 5.00 mm against the cleaned mask (4.74 raw), over 1.0 mm, from the root fillet and the hem-band open/close.
- Drop fit max diff 1.29 mm (limit 0.2): the two +-197.59 drops read a different bulb width after the seam smoothing changed their shape.
- Seam fix failed visually: the hem-band open/close cut a visible horizontal groove across every drop at the hem line and shortened two middle drops. The seam is not smooth.

## Drop rows: mask vs built (mm)

| # | x mm | mask root | built root | mask narrow | built narrow | mask bulb | built bulb | mask length | built length | widest pts | round err |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | -228.30 | 23.42 | 24.13 | 19.95 | 19.95 | 27.64 | 27.64 | 81.50 | 81.36 | 1 | 0.146 |
| 2 | -197.59 | 24.23 | 24.95 | 21.50 | 21.50 | 21.51 | 21.51 | 22.69 | 22.62 | 0 | 0.084 |
| 3 | -166.87 | 24.57 | 25.86 | 22.89 | 22.89 | 27.64 | 27.64 | 81.69 | 81.60 | 1 | 0.153 |
| 4 | -98.35 | 25.60 | 25.68 | 25.62 | 25.60 | 26.02 | 26.02 | 23.57 | 23.50 | 1 | 0.056 |
| 5 | -49.32 | 17.74 | 17.61 | 10.90 | 11.02 | 18.85 | 18.85 | 22.70 | 22.63 | 1 | 0.061 |
| 6 | 49.32 | 17.74 | 17.61 | 10.90 | 11.02 | 18.85 | 18.85 | 22.70 | 22.63 | 1 | 0.061 |
| 7 | 98.35 | 25.60 | 25.68 | 25.62 | 25.60 | 26.02 | 26.02 | 23.57 | 23.50 | 1 | 0.056 |
| 8 | 166.87 | 24.57 | 25.86 | 22.89 | 22.89 | 27.64 | 27.64 | 81.69 | 81.60 | 1 | 0.153 |
| 9 | 197.59 | 24.23 | 24.95 | 21.50 | 21.50 | 21.51 | 21.51 | 22.69 | 22.62 | 0 | 0.084 |
| 10 | 228.30 | 23.42 | 24.13 | 19.95 | 19.95 | 27.64 | 27.64 | 81.50 | 81.36 | 1 | 0.146 |

## Views

- V141-hem-4x.png (same crop/ppm): drops are smooth with one bulb each, BUT visible horizontal seam groove at the hem line across every drop; worse than V140.
- V141-front.png, V141-overlay.png, V141-front-vs-reference.png, V141-side.png, V141-top.png: rest as V140.

## Clock

| step | elapsed s | step s |
|---|---:|---:|
| start | 0.0 | 0.0 |
| gel_trace_hem | 2.2 | 2.2 |
| bodies_guard | 29.7 | 27.5 |
| render_front | 40.4 | 10.7 |
| render_side | 50.7 | 10.3 |
| render_top | 60.9 | 10.2 |
| render_hem_zoom | 68.3 | 7.4 |
| render_overlay | 68.4 | 0.1 |

Slowest step: render_top 10.2 s (render_side 10.3 s, render_front 10.7 s, render_hem_zoom 7.4 s). Whole job 68.5 s; no step over 5 min.

## Files

- job: docs/missions/h1-58/engine/job_v141.py; report: job-v141-report.json; outline: step8v141-vest-outline.json; views V141-*.png.
- V140 and V141 remain uncommitted.

## SHAs

- Head at start: a224a00f (V139, pushed). No new commit.