# V139 — hem and drops follow the photo outline (guard PASS)

Vest only. Pendant, Neko, Cosmos branch and old evidence untouched. Start head 1daa2cc3 (V138, pushed). Size kept: 495 mm wide x 466 mm body. Job 66.4 s; guard PASS.

## What changed

- The hem is no longer a straight bar plus pins plus balls. The gel outline in the hem band is taken straight from the elevation mask (refpack-02 elevation, 1 px = 0.48329 photo px scale, fitted x 495/405, y 466/444.8), as one closed curve with the 10 drops included, traced and smoothed like the sides (outer ring blur sigma 2.0 mm, then left/right mirror).
- No hand-built drop shapes: no necks, no circles, no tip balls. Old drip-ball/core bodies: 0.
- Drops follow the mask: thick at the root, the neck narrows only a little, the hem edge between drops is wavy and sits higher than the old straight bar.
- Symmetry: left half traced, mirrored; largest left/right boundary gap 0.05 mm.
- Openings 38 / 19 mirror pairs, neck, shoulders, hardware, colour, thickness and edge are unchanged from V138.

## Checks (from job JSON)

| check | value | ok |
|---|---|---|
| width | 495.00 mm | True |
| body height (top to hem line y 82.02) | 466.00 mm | True |
| full length | 548.01 mm (target 547.3, +0.71) | True |
| openings / mirror pairs | 38 / 19 | True |
| drops | 10 | True |
| root width >= 0.55 of bulb width, all drops | min ratio 0.863 | True |
| no ball at tip separate from drop body | 0 ball/cores, 0 separate bodies | True |
| hem edge follows mask, largest gap | **0.976 mm** (whole outline also 0.976 mm, limit 1.0) | True |
| left/right symmetry gap | 0.050 mm | True |
| thin plates 3.4 / 3.9 / 4.0 / 4.0 / 4.0 mm, recess 0.5, max proud 3.5 | unchanged | True |
| gel thickness / edge | 12.0 / 4.0 mm | True / True |
| hardware gaps | 0 | True |
| watertight bodies / non-manifold | 52 / 0 | True |
| legacy drip_ball_ok / drip_core_ok (0 balls/cores) | True / True | True |
| pass | True | True |

## Drop rows: mask values vs built values (mm)

Root width is measured 1 mm below the hem line; neck width is the 10th percentile between 30% length and the root; bulb width is the widest lower 45%; length is from the hem line to the tip.

| # | x mm | mask root | built root | mask neck | built neck | mask bulb | built bulb | mask length | built length | root/bulb built |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | -228.30 | 20.49 | 20.48 | 20.14 | 20.31 | 22.00 | 22.00 | 81.50 | 81.37 | 0.931 |
| 2 | -197.59 | 21.41 | 21.41 | 20.27 | 20.05 | 20.64 | 20.54 | 22.69 | 22.57 | 1.042 |
| 3 | -166.87 | 21.50 | 21.54 | 20.07 | 20.08 | 22.00 | 22.00 | 81.69 | 81.30 | 0.979 |
| 4 | -98.35 | 22.00 | 22.00 | 22.00 | 22.00 | 22.00 | 22.00 | 23.57 | 23.34 | 1.000 |
| 5 | -49.32 | 16.20 | 15.88 | 11.03 | 12.01 | 18.85 | 18.41 | 22.70 | 22.58 | 0.863 |
| 6 | 49.32 | 16.14 | 15.88 | 11.04 | 12.01 | 18.84 | 18.41 | 22.69 | 22.58 | 0.863 |
| 7 | 98.35 | 22.00 | 22.00 | 22.00 | 22.00 | 22.00 | 22.00 | 23.56 | 23.34 | 1.000 |
| 8 | 166.87 | 21.53 | 21.54 | 20.07 | 20.08 | 22.00 | 22.00 | 81.68 | 81.30 | 0.979 |
| 9 | 197.59 | 21.41 | 21.41 | 20.26 | 20.05 | 20.63 | 20.54 | 22.70 | 22.57 | 1.042 |
| 10 | 228.30 | 20.49 | 20.48 | 20.16 | 20.31 | 22.00 | 22.00 | 81.50 | 81.37 | 0.931 |

The mask itself has **4 long drops** (two outer pairs at ±228.3 mm and ±166.87 mm, 81.3–81.4 mm built) and **6 short drops** (22.6–23.3 mm built, at ±197.59, ±98.35, ±49.32 mm). This is the photo outline; the built drops follow the mask within 0.4 mm in length. Two inner drops (±49.32) have the narrow neck with a bulb, like the photo; the other drops are thick from root to tip. Every drop has root width >= 0.86 of its bulb width (check limit 0.55).

## Views (opened)

1. V139-front.png — 1x whole vest, ppm 1.35, text WIDTH 495.0 mm / BODY 466.0 mm / FULL 548.0 mm. Eyes: gel runs down into thick drops with wide roots; wavy hem edge sits higher than the old bar; no pins, no balls; 38 openings and hardware as V138.
2. V139-hem-4x.png — hem zoom, x -258..258 mm, y -3..162.0 mm, ppm 10.0 (highest that fits the clock; ppm 30 would be 15480 px wide and about 1.1 GB float buffer). Eyes: 10 thick drops directly from the gel body; wide roots; wavy arches between drops; two small bulb drops near the centre; no separate balls; no stumps.
3. V139-overlay.png — front-elevation overlay with photo mask. Eyes: red model outline follows the white photo mask along the sides, hem arches and every drop tip; orange openings and blue hardware rings at the photo spots.
4. V139-front-vs-reference.png — model next to photo reference. Eyes: hem shape and drop pattern match the photo drop for drop; body, neck and openings match at the new size.
5. V139-side.png, V139-top.png — unchanged from V138: 12 mm gel, thin plates flush, no blocks.

Dropped view: none. Hem zoom bounds raised to y 162.0 mm so the whole wavy hem edge is in view; ppm 10.0.

## Clock (elapsed and per-step seconds)

| step | elapsed s | step s |
|---|---:|---:|
| start | 0.0 | 0.0 |
| gel_trace_hem | 1.0 | 1.0 |
| bodies_guard | 28.6 | 27.6 |
| render_front | 39.1 | 10.5 |
| render_side | 49.1 | 10.0 |
| render_top | 59.1 | 10.0 |
| render_hem_zoom | 66.3 | 7.2 |
| render_overlay | 66.4 | 0.1 |

- Slowest step: render_front at 10.5 s (render_top 10.0 s, render_side 10.0 s, render_hem_zoom 7.2 s). Whole job 66.4 s; no step over 5 minutes.
- Outline/parameter change only; all V138 checks kept and passing (fail list empty).

## Files

- job: docs/missions/h1-58/engine/job_v139.py
- report: job-v139-report.json; outline: step8v139-vest-outline.json; meshes part-*.stl; views V139-*.png.
- Playbook step vest-hem-mask-drops-v139; journal leluverse/self/journal/2026-12-20-h1-58-v139-vest-hem-drops.md.

## SHAs

- Head at start: 1daa2cc3 (V138, pushed). V139 commit SHA is in the final message.