# PENDANT P210 — P206 shape plus three small patches (job pass: False)

Branch mission/vest-pendant-looks; base P206 commit d6115e15. Pendant emblem only. Bail, vest V148, Neko, Cosmos and the 466/495 clock were not changed.

## What changed
- Kept the P206 sharp band shape and contours, then applied the three patches in job_p210.py.
- Patch 1 cuts material outside the side band near each circle crossing; Patch 2 adds straight side and bottom extensions; Patch 3 uses the P208 vertical-top fix.
- Render, job, STL, images committed first as db87b8d0.

## Check numbers (pass False)
- Holes before/after: **7 / 9** (must both be 7) — FAIL
- P206 band preserved: **0.8378** (limit >= 0.98) — FAIL
- Change outside patches: **0.0589 mm** (limit <= 0.03) — FAIL
- Extension straightness: **0.0 mm** — PASS
- Bottom corner gaps: BL **0.0 mm**, BR **0.0 mm**; overshoot **0.0 mm2** — PASS
- Vertical top widths: **[0.3904, 0.384, 0.3775, 2.4, 1.0806] mm**, mean 0.9265, dev **1.9764 mm** (limit <= 0.05) — FAIL
- Vertical top straightness: **0.0107 mm** (limit <= 0.02) — PASS
- Render mask vs photo mask IoU: **0.7794** (limit >= 0.94) — FAIL
- Edge ramp worst: **1.184 px** (0.0296 mm) at crop y,x [383, 79] — PASS
- Mirror symmetry: **0.0739 mm** (limit <= 0.05) — FAIL
- Watertight **True**; open edges **0**; non-manifold **0**; bodies **70** — PASS
- Inside glass **True**; margin **2.875 mm** (limit >= 2.0) — PASS
- Bounds **[-4.951, 9.55, 4.931, 22.746] mm**; area **31.243 mm2**; holes **9**
- Glass luminance **24.3** (limit < 25) — PASS
- Side width **0.4715 mm**; bottom width **0.6 mm**

## Why it fails
The side centre line fit came out near-vertical (a=0.0053, b=-1.7921), so the side/bottom extensions landed in the wrong place. This opened the holes to 9, dropped the P206 preserve fraction, changed the band outside the patch zones and lowered IoU. The vertical width samples hit the triangle/crossbar.

## Clock
- Job elapsed **116.5 s**; slowest step **front_40ppm** at **80.2 s**.

## Files
P210-front.png, P210-emblem-photo-vs-render.png, P210-emblem-zoom.png, P210-patches-4x.png, job-p210-report.json, part-*.stl, job_p210.py.
