# PENDANT P207 — photo threshold union and eight fitted features (FAIL)

Branch mission/vest-pendant-looks; base head 45eada9d. Pendant emblem only. Bail, vest V148, Neko, Cosmos and Heru's 466/495 vest clock were not changed.

## What changed
- Built three threshold masks from the reference photo in the P202 sym frame: V thresholds [105.0, 89.25, 73.5] (S 85, H 80..165), unioned them.
- Measured stroke growth across 30 scan places: widest **0.1473 mm** (limit 0.03 mm) — FAIL.
- Fit 8 named features on the photo band skeleton in 0.8 mm corridors: 7 straight lines and one true circle; exact mirror symmetry; widths per feature clamped [0.35,0.60]. Clamps: {'vertical_centre_line': [0.6076, 0.6]}.
- Extended all lines to intersections for clean junctions. Flat emissive render, glow and bloom off, 40 px/mm. Render committed first as fdd75645.

## Check numbers (job pass: False)
- Fit residuals (limit 0.04 mm): {'left_outer_side': 0.7994, 'right_outer_side': 0.7995, 'bottom_edge': 0.6402, 'horizontal_crossbar': 0.7901, 'vertical_centre_line': 0.7859, 'inner_slant_left': 0.7989, 'inner_slant_right': 0.7964, 'circle': 0.7989} — FAIL
- Junction gaps (limit 0.10 mm): {'apex_left_side': 0.0, 'apex_right_side': 0.0, 'apex_vertical': 0.0, 'bottom_left_corner': 0.0, 'bottom_right_corner': 0.0, 'crossbar_left_side': 0.0, 'crossbar_right_side': 0.0, 'crossbar_vertical': 0.0} — PASS
- Overshoot max: **0.0 mm** (limit 0.10) — PASS
- Straightness max (limit 0.02 mm): 0.0 mm — PASS by construction, not independently measured
- Render mask vs photo mask IoU: **0.4557** (limit 0.93) — FAIL
- Edge ramp worst 10-90%: **2.541 px** = 0.0635 mm (limit 1.5 px) — FAIL; worst at crop y,x [396, 349]
- Mirror symmetry max deviation: **0.0 mm** (limit 0.05) — PASS
- Watertight **True**; open edges **0**; non-manifold edges **0**; bodies **70** — PASS
- Inside glass **True**; margin **3.255 mm** (limit 2.0) — PASS
- Bounds **[-4.503, 9.772, 4.503, 22.441] mm**; area **40.863 mm²**; holes 12
- Glass luminance **24.3** (limit <25) — PASS
- Feature widths mm: {'left_outer_side': 0.5081, 'right_outer_side': 0.5081, 'bottom_edge': 0.3922, 'horizontal_crossbar': 0.5386, 'vertical_centre_line': 0.6, 'inner_slant_left': 0.5714, 'inner_slant_right': 0.5714, 'circle': 0.4932}

## Visual
The render is rejected by eye: strokes are too thick, the top is a wedge, the bottom is fused, and the fit residuals show the fitted lines are up to 0.80 mm from the corridor band points. The union also grows strokes by 0.1473 mm, over the 0.03 mm limit.

## Clock
Slowed by one crash in the report line after the render; job elapsed **120.2 s**, slowest **front_40ppm** at 81.9 s. Session ran past 5 minutes.

## Files
P207-front.png, P207-emblem-photo-vs-render.png, P207-emblem-zoom.png, P207-lines-on-photo.png, P207-mask-union.png, job-p207-report.json, part-*.stl, job_p207.py.
