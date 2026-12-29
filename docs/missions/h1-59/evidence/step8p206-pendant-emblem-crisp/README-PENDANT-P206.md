# PENDANT P206 — emblem from the photo band, sharp polygons, flat emissive

Branch mission/vest-pendant-looks; base head aa148981. Pendant emblem only. Bail, vest V148, Neko and Cosmos were not changed. Heru clock stays 466 body / 495 wide vest.

## What changed
- Took the committed photo-band emblem mask from step8p203 (P202-sym-mask.png, same crop, scale and glass-centre registration).
- Extracted every contour with holes, simplified each with cv2.approxPolyDP at epsilon **0.02 mm**, converted to mm, and extruded the sharp polygons with square tops and straight sides at current emblem relief depth. No stroke widening, no centrelines, no fitted lines.
- Emblem render is flat emissive with glow and bloom off. Render framing is the P203 comparison crop at 40 px/mm. P206-emblem-zoom.png is the 4x crop with photo above render.
- Render, job and STL files committed first as **d6115e15**.

## Check numbers (job pass: True)
- Render mask vs photo mask IoU: **0.9426** (limit >= 0.90) — PASS
- Edge sharpness 10% to 90% worst ramp: **1.175 px** at 40 px/mm = **0.0294 mm** (limit <= 1.5 px = 0.0375 mm) — PASS; worst edge at crop y,x = [381, 80]
- Named feature coverage, 40 samples each, render within 0.08 mm for >= 90%:
  - left_outer_triangle_side: **1.0**
  - right_outer_triangle_side: **1.0**
  - horizontal_base_line: **1.0**
  - vertical_centre_line: **1.0**
  - circle_full_360: **1.0**
  - inner_slant_left: **1.0**
  - inner_slant_right: **1.0**
- Mirror symmetry max deviation: **0.03853 mm** (limit <= 0.05 mm) — PASS
- All watertight: **True**; open edges **0**; non-manifold edges **0**; bodies **70** — PASS
- Emblem inside glass: **True**; margin **2.35 mm** (limit >= 2.0 mm) — PASS
- Emblem bounds: **[-5.619, 9.445, 5.599, 22.746] mm**; area **32.315 mm²**; holes **7**
- Glass sample RGB: **[35, 22, 15]**; luminance **24.3** (limit < 25) — PASS
- Photo contours: **12**; approx epsilon **0.02 mm**

## Clock
- Job elapsed: **124.7 s**. Slowest step: **front_40ppm** at **86.2 s**.
- The full session ran past the 5-minute visible clock because the edge-ramp check needed corrections.

## Files
- P206-front.png (40 px/mm), P206-emblem-photo-vs-render.png, P206-emblem-zoom.png, P206-edge-ramp.png, job-p206-report.json, part-*.stl, job_p206.py.
