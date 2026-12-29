# V138 — vest 495 x 466 (Heru size) + clean hem with 10 drops (guard PASS)

Vest only. Pendant, Neko, Cosmos branch and old evidence untouched. Head at start a1a8be46 (P198, pushed). Clock started at job start; job 64.1 s. Guard PASS.

## What changed

- Size: Heru choice 495 mm wide x 466 mm body (shoulder top to hem), one scale per axis from refpack-02 elevation. x 495/405 = 1.2222, y 466/444.8 = 1.0477. Width 495.0 mm, body 466.0 mm, full length 547.96 mm (target 547.3, +0.7).
- Gel and openings traced from the photo and fitted to the new body: **38 openings, 19 mirror pairs**, exact left-right symmetry (left half + mirrored copy), scoop neck, full shoulders.
- Hem fault fixed: old traced drips, stumps and spikes are fully removed. The gel body is cut to a clean straight hem line at y 81.94 mm, hem straight length 381.0 mm,
  and **10 hand drops** hang from it: 2 long at 81.3 mm (outer), 8 short at 22.63 mm, drop radius 8.61 mm, clean neck at each root.
- Old drip balls and cores from the V136 mask were removed (0 built).
- Hardware moved with the body at the same fractions of width and height as V137: chest discs x -158.3 / +169.5, y 413.9 / 412.4; centre module (2.7, 259.2); waist boxes (-214.4, 178.7) / (210.3, 178.7). Thin plates: disc face 3.4, lime ring 3.9, bezel 4.0, module 4.0, waist box 4.0 mm; back recess 0.5 mm; max proud 3.5 mm.
- Kept: gel colour #6FA82A, thickness 12.0 mm, edge 4.0 mm.

## Checks (from job JSON)

| check | value | ok |
|---|---|---|
| width | 495.00 mm | True |
| body height (shoulder top to hem) | 466.00 mm | True |
| full length | 547.96 mm (target 547.3) | True |
| openings | 38 | True |
| mirror pairs | 19 | True |
| hem drops | 10 (2 x 81.30 mm, 8 x 22.63 mm, r 8.61 mm) | True |
| hem clean straight line | 381.0 mm, no stumps/spikes | True |
| thin plates (face / ring / bezel / module / waist box) | 3.4 / 3.9 / 4.0 / 4.0 / 4.0 mm | True |
| recess | 0.5 mm | True |
| max proud | 3.5 mm | True |
| gel thickness / edge | 12.0 / 4.0 mm | True / True |
| watertight bodies / non-manifold | 52 / 0 | True |
| hardware gaps | 0 | True |
| pass | True | True |

Legacy key `drip_ball_ok` is False by design: the old mask drip balls were removed with the stumps; it is not in pass. Seats info has 2 waist mask fills; 38 openings are true gel openings.

## Views (opened)

1. V138-front.png — 1x whole vest, ppm 1.35, with text WIDTH 495.0 mm / BODY 466.0 mm / FULL 548.0 mm. Eyes: full shoulders, scoop neck, 38 openings as clean ovals in exact mirror, chest discs, module and waist boxes thin on gel, straight clean hem with 10 drops (2 long outer, 8 short).
2. V138-hem-4x.png — hem 4x, full hem width x -258..258 mm, y -3..91.9 mm, ppm 6.0. Eyes: clean straight hem line; 10 drops with clean necks; 2 long at the outer edges, 8 short; no stumps, no spikes, no old lumps.
3. V138-overlay.png — front-elevation overlay with photo mask. Eyes: red model outline follows the photo body and hem row; orange openings follow the photo holes; blue hardware rings at the photo spots. New straight hem sits at the photo hem row.
4. V138-front-vs-reference.png — model next to photo reference. Eyes: body shape, neck arc, shoulders, band and opening pattern match the photo at the new size; hem is cleaned (straight line with drops) where the photo has wavy drip roots.
5. V138-side.png — side view. Eyes: gel 12 mm thick, edges rounded, plates thin and flush on the front, no blocks.
6. V138-top.png — top view. Eyes: 12 mm gel slab, plates thin and flat, drip roots even along the hem.

Dropped/clipped view: none dropped from the list. One resolution clip: the hem 4x is ppm 6.0, not ppm 30. At ppm 30 the full 516 mm hem width would be 15480 px wide and need about 0.5 GB float buffer; ppm 6.0 keeps all 10 drips and the hem edge full size inside the 5-minute clock. All other views are at ppm 1.35.

## Clock (elapsed and per-step seconds)

| step | elapsed s | step s |
|---|---:|---:|
| start | 0.0 | 0.0 |
| gel_trace_hem | 0.4 | 0.4 |
| bodies_guard | 27.2 | 26.8 |
| render_front | 37.9 | 10.7 |
| render_side | 47.9 | 10.0 |
| render_top | 58.0 | 10.1 |
| render_hem_4x | 63.9 | 5.9 |
| render_overlay | 64.0 | 0.1 |

- Slowest step: render_top / render_side / render_front (about 10 s each; whole job 64.1 s); no step over 5 minutes.
- Total job 64.1 s, well under 20 min and the 5-minute-per-step clock.

## Files

- job: docs/missions/h1-58/engine/job_v138.py
- report: job-v138-report.json; outline: step8v138-vest-outline.json; meshes part-*.stl; views V138-*.png.
- Playbook step vest-495x466-clean-hem-v138; journal leluverse/self/journal/2026-12-20-h1-58-v138-vest-495x466.md.

## SHAs

- Head at start: a1a8be46 (P198, pushed). V138 commit SHA is in the final message.