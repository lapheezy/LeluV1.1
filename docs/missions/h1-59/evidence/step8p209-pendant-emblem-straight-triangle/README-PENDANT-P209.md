# PENDANT P209 — outer triangle rebuilt as three straight bands (FAIL)

Branch mission/vest-pendant-looks; base head fc709d9c. Pendant emblem only. Bail, vest V148, Neko, Cosmos and the 466/495 clock were not changed.

## What changed
- Kept P208 circle, crossbar, inner slants and straightened vertical top.
- Rebuilt outer triangle as three straight flat-square-ended bands from measured photo values. Job pass is **False** and this build is not accepted.

## Check numbers (job pass: False)
- Band widths: left **0.4541 mm**, right **0.4541 mm**, bottom **0.6 mm**
- Corners: apex **[0.0, 22.526]**, bottom-left **[-4.754, 9.705]**, bottom-right **[4.754, 9.705]**
- Straightness: left **0.1036 mm**, right **0.1168 mm**, bottom **0.0 mm** (limit 0.02) — FAIL (left/right)
- Width evenness: 0.0 mm each (limit 0.01) — PASS
- Left/right width difference: **0.0 mm** — PASS
- Protrusion count: **0** — PASS
- Junction gaps: {'apex': 0.0, 'bottom_left': 0.0, 'bottom_right': 0.0, 'crossbar_left_side': 0.0, 'crossbar_right_side': 0.0, 'crossbar_vertical': 0.0} (limit 0.10) — PASS
- Overshoot max: **0.0 mm** — PASS
- Vertical top widths: [0.3929, 1.6896, 0.3929] mm, mean 0.8251, dev **0.8644 mm** (limit 0.05) — FAIL
- Vertical top straightness: **0.0 mm** — PASS
- Render vs photo IoU: **0.3652** (limit 0.94) — FAIL; vs P206 base 0.3331
- Edge ramp worst: **1.152 px** = 0.0288 mm at 40 px/mm; worst at [384, 79] — PASS
- Mirror symmetry: **0.04168 mm** — PASS
- Watertight **True**; open edges **0**; non-manifold **0**; bodies **70** — PASS
- Inside glass **True**; margin **2.26 mm**; bounds **[-5.619, 9.406, 5.599, 22.628]**; area **73.687 mm²**; holes 0
- Glass luminance **7.4** — PASS

## Clock
Job elapsed **117.0 s**; slowest step **front_40ppm** at **79.9 s**. Session ran past 5 minutes.

## Files
P209-front.png, P209-emblem-photo-vs-render.png, P209-emblem-zoom.png, P209-corners-4x.png, P209-edge-ramp.png, job-p209-report.json, job_p209.py, STL files.
