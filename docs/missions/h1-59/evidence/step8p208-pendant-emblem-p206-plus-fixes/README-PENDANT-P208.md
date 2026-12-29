# PENDANT P208 — P206 sharp band plus three fixes

Branch mission/vest-pendant-looks; base head 89aa69b4, P206 base d6115e15 / d53b0666. Pendant emblem only. Bail, vest V148, Neko, Cosmos and the 466/495 clock were not changed.

## What changed
- Kept the P206 sharp band shape and contours.
- Built the P207 photo union masks at V thresholds **105.0, 89.25, 73.5** (S > 85, H 80..165) in the same P202 registration. The union grew strokes by **0.1473 mm** vs base, so it was used only as a delta source.
- Added delta pixels only inside the three 0.8 mm lower triangle corridors (bottom-left to circle meet, bottom-right to circle meet, bottom-left to bottom-right). No other delta pixels were added.
- Rebuilt the top 1.2 mm of the vertical centre band as a straight continuation at the measured mean band width **0.4236 mm**, x = -0.0098 mm.
- Simplified contours at 0.02 mm and extruded sharp at the same relief. Flat emissive, glow and bloom off, 40 px/mm, P203 crop framing.
- Render, job, STL files and images committed first as **f4c35c4e**.

## Check numbers (job pass: **False**)
- Width widening outside corridors/top, sampled 30 places: **0.0 mm** (limit <= 0.03) — PASS
- P206 band preserved: **1.0** (limit >= 0.98) — PASS
- Added pixels outside corridors/top: **0** (limit 0) — PASS
- Lower sides straightness max deviation: **1.7281 mm** (limit <= 0.03) — FAIL
- Junction gaps: bottom_left **0.0**, bottom_right **0.0**, left_side_circle **0.0**, right_side_circle **0.0 mm** (limit <= 0.10) — PASS
- Vertical top deviation from straight: **0.0092 mm** (limit <= 0.02) — PASS
- Vertical top width mean **0.7366 mm**, deviation **0.6779 mm** (limit <= 0.05) — FAIL
- Render mask vs photo mask IoU: **0.9399** (limit >= 0.94) — FAIL; vs P206 base reported **0.8814**
- Edge sharpness worst 10-90 % ramp: **1.193 px** at 40 px/mm = **0.0298 mm** (limit <= 1.5 px) — PASS; worst edge at crop y,x **[382, 80]**
- Mirror symmetry max deviation: **0.04393 mm** (limit <= 0.05) — PASS
- Watertight **True**; open edges **0**; non-manifold edges **0**; bodies **70** — PASS
- Emblem inside glass **True**; margin **2.35 mm** (limit >= 2.0) — PASS
- Bounds **[-5.619, 9.406, 5.599, 22.746] mm**; area **34.865 mm²**; holes **9**
- Glass luminance **7.4** (limit < 25) — PASS

## Why it fails
The kept photo delta still has small width wobble along the lower sides, so lower-side straightness is 1.7281 mm. The top-band width check sees the triangle apex merging with the vertical band, giving 0.6779 mm spread. Render IoU is 0.9399, just below 0.94.

## Clock
- Job elapsed **124.5 s**; slowest step **front_40ppm** at **84.6 s**.
- The session ran past the 5-minute clock.

## Files
- P208-front.png (40 px/mm), P208-emblem-photo-vs-render.png, P208-emblem-zoom.png (4x, photo above render), P208-added-parts.png (grey P206, red added, 4x views at both bottom corners and vertical top), P208-edge-ramp.png, job-p208-report.json, part-*.stl, job_p208.py.
