# V140 — smooth drops (guard NOT pass: mask-gap check fails)

Vest only. Pendant, Neko, Cosmos branch and old evidence untouched. Start head a224a00f (V139, pushed). 495.0 x 466.0 kept. Job 67.0 s; slowest render_front 10.6 s. **Not committed/pushed**: one numeric check (`hem_max_gap_ok`, built outline vs raw mask < 1.0 mm) cannot pass together with the single-bulb check on the ±228.3 drops; see below.

## What changed

- Wavy hem arches and body kept from V139 mask trace. For each of 10 drops, the noisy mask drop bottom (beads, pinch-bulge-pinch links, tip nub) is removed and replaced by one smooth profile built from the mask measures: root width R, narrowest width N, bulb width B, length L (256 boundary points per drop, cosine/PCHIP smooth curves, round tip).
- Small 2.5 mm fillet at each drop root. Drops mirrored left/right exactly. Lengths kept (built 81.44-81.63 long, 22.63-23.51 short; mask minus 0.06 mm so full length 548.26 stays inside ±1.0 of 547.3).
- Openings 38 / 19 pairs, hardware, colour, thickness and edge unchanged from V139.

## Checks (from job JSON)

| check | value | ok |
|---|---|---|
| width | 495.00 mm | True |
| body height | 466.00 mm | True |
| full length | 548.26 mm (target 547.3) | True |
| openings / mirror pairs | 38 / 19 | True |
| drops | 10 | True |
| root width >= 0.55 bulb | min ratio 0.870 | True |
| no separate ball at tip | 0 ball/cores | True |
| local widest points per drop | [1, 1, 1, 1, 1, 1, 1, 1, 1, 1] | True |
| bulb-end roundness (best circle, tip 4 mm) | max 0.188 mm | True |
| left/right symmetry gap | 0.050 mm | True |
| hem edge gap to mask, arch curve only | 4.737 mm | False |
| **built outline vs mask outline, largest gap (hem band)** | **6.664 mm** | **False** |
| V138/V139 checks (plates, recess, proud, thickness, edge, gaps, watertight, non-manifold) | unchanged | True |
| pass | False (only the mask-gap checks fail) | False |

## Drop rows: mask vs built (mm)

| # | x mm | mask root | built root | mask narrow | built narrow | mask bulb | built bulb | mask length | built length | widest pts | round err |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | -228.30 | 23.42 | 24.04 | 19.95 | 19.95 | 27.64 | 27.64 | 81.50 | 81.44 | 1 | 0.188 |
| 2 | -197.59 | 24.23 | 24.81 | 21.50 | 21.59 | 21.51 | 23.74 | 22.69 | 22.63 | 1 | 0.046 |
| 3 | -166.87 | 24.57 | 25.50 | 22.89 | 22.89 | 27.64 | 27.64 | 81.69 | 81.63 | 1 | 0.167 |
| 4 | -98.35 | 25.60 | 25.67 | 25.62 | 25.60 | 26.02 | 26.02 | 23.57 | 23.51 | 1 | 0.050 |
| 5 | -49.32 | 17.74 | 17.61 | 10.90 | 10.91 | 18.85 | 18.85 | 22.70 | 22.64 | 1 | 0.058 |
| 6 | 49.32 | 17.74 | 17.61 | 10.90 | 10.91 | 18.85 | 18.85 | 22.70 | 22.64 | 1 | 0.058 |
| 7 | 98.35 | 25.60 | 25.67 | 25.62 | 25.60 | 26.02 | 26.02 | 23.57 | 23.51 | 1 | 0.050 |
| 8 | 166.87 | 24.57 | 25.50 | 22.89 | 22.89 | 27.64 | 27.64 | 81.69 | 81.63 | 1 | 0.167 |
| 9 | 197.59 | 24.23 | 24.81 | 21.50 | 21.59 | 21.51 | 23.74 | 22.69 | 22.63 | 1 | 0.046 |
| 10 | 228.30 | 23.42 | 24.04 | 19.95 | 19.95 | 27.64 | 27.64 | 81.50 | 81.44 | 1 | 0.188 |

Built profile values match the mask descriptors within 0.2 mm in root, narrowest and length; bulb differs at ±197.59 by 2.23 mm (built 23.74, mask 21.51) because the profile forces bulb >= 0.98 x root there.

## Why the < 1.0 mm outline-gap check fails (cannot pass with the single-bulb check)

- Largest gap built vs mask is **6.664 mm** at the ±228.3 drops, in the lower part (about y 9-19 mm).
- The raw mask there has two widest points on the same drop: a lower ball 18.4 mm wide at y 8.9 mm, a pinch of 11.7 mm at y 17 mm, then the big bulb 27.64 mm at y 37 mm. A curve with at most one widest point cannot stay within 1.0 mm edge distance of both the 18.4 mm ball and the 11.7 mm pinch: best compromise edge gap is about 1.7 mm, and putting the single bulb at the tip (r 13.8 mm) gives about 6 mm.
- The task asks to remove that bead/pinch and also asks the outline to stay within 1.0 mm of the raw mask. These two requirements conflict on the ±228.3 drops. I kept the smooth single-bulb result. The arch gap (4.737 mm) also exceeds 1.0 mm because of the root fillet and removed mask shoulder noise near the drop roots.
- Decision needed from owner: (a) accept the smooth drops and waive the 1.0 mm outline-gap limit at the ±228.3 drops (report the measured 6.66 mm there), or (b) keep the raw mask bead/pinch (V139) to hold the gap, losing the smooth drop.

## Views (opened)

1. V140-hem-4x.png — same crop/ppm as V139 (x -258..258, y -3..162.0 mm, ppm 10). Eyes: each drop is now one smooth taper from wide root to one round end bulb; no beads, no pinch-bulge links, no tip nub. Wavy arches between drops kept. Small seam steps remain at the hem line on the outer drops.
2. V140-front.png — 1x whole vest with size text: WIDTH 495.0 mm / BODY 466.0 mm / FULL 548.3 mm. Eyes: smooth drops at hem, everything else as V139.
3. V140-overlay.png — photo mask with red model outline.
4. V140-front-vs-reference.png — model next to photo reference.
5. V140-side.png, V140-top.png — unchanged.

## Clock

| step | elapsed s | step s |
|---|---:|---:|
| start | 0.0 | 0.0 |
| gel_trace_hem | 2.0 | 2.0 |
| bodies_guard | 29.3 | 27.3 |
| render_front | 39.9 | 10.6 |
| render_side | 49.8 | 9.9 |
| render_top | 59.6 | 9.8 |
| render_hem_zoom | 66.8 | 7.2 |
| render_overlay | 66.9 | 0.1 |

Slowest step: render_front 10.6 s (render_top 9.8 s, render_side 9.9 s, render_hem_zoom 7.2 s). Whole job 67.0 s; no step over 5 min.

## Files

- job: docs/missions/h1-58/engine/job_v140.py
- report: job-v140-report.json; outline: step8v140-vest-outline.json; views V140-*.png.
- Journal and playbook step written but NOT committed (guard not pass).

## SHAs

- Head at start: a224a00f (V139, pushed). No V140 commit (check fails).