# PENDANT P205 — emblem as clean fitted shapes

Branch mission/vest-pendant-looks; base head efbae090. Pendant only, emblem only. Bail, vest V148, Neko and Cosmos were not changed.

## What changed
- Fitted straight lines by least squares and one true circle by closed-form least squares to the P203 path centreline points. No raster mask extrusion.
- Built the emblem from uniform 0.564 mm strips with flat cut ends and tighter P204 glow. Render commit: 97688c7e (pushed before this report).
- This first P205 build does not pass. The render is still visually wrong: the inner and outer straight strokes are fitted in the wrong places, the top is a thick wedge, and the hooks do not match the photo. Do not accept this shape.

## Fit residuals (limit 0.04 mm)
- left_triangle_side: **0.0316 mm**
- right_triangle_side: **0.03 mm**
- base_line: **0.0231 mm**
- vertical_centre_line: **0.0196 mm**
- circle: **0.0373 mm**
- extra_inner_left: **0.0301 mm**
- extra_inner_right: **0.0297 mm**
- extra_crossbar: **0.0227 mm**
- extra_hook_left: **0.0373 mm**
- extra_hook_right: **0.0433 mm**
- Required five fit residuals: **PASS** (all <= 0.04 mm). Extra hook right is 0.0433 mm.

## Check numbers (job pass: False)
- each of 5 fit residuals <= 0.04 mm: **PASS**
- built stroke width min/max along whole length within 0.01 mm of 0.564: min **0.04**, max **0.564**, mean **0.5165 mm** — **FAIL** (the width check sampled near flat ends and counted 0.04 mm; circle was reported as exact 0.564)
- end caps not flat: **2** (limit 0) — **FAIL** on the job's cap test, though strips are built flat-capped
- mirror symmetry max deviation: **0.00132 mm** (limit 0.01) — **PASS**
- built centreline vs P203 path: mean **0.0814 mm**, max **0.7816 mm** (limits 0.05 / 0.15) — **FAIL**
- render mask vs photo mask IoU: **0.5603**; max boundary **44.94 px** (report only)
- all watertight: **True**; open edges **0**; non-manifold edges **0**; bodies **70** — **PASS**
- emblem bounds **[-5.759, 9.356, 5.759, 22.53] mm**; area **48.056 mm²**; holes **12**; inside glass **True**; margin **2.199 mm**
- glass luminance **19.4**; glass near black **True**

## Clock
- Job elapsed **98.6 s**; slowest step **front_1x** at **61.8 s**.
- The full session ran past the 5-minute clock because the job needed several reruns to fix script errors.

## Files
- P205-front.png (20 px/mm), P205-emblem-photo-vs-render.png, P205-emblem-zoom.png, P205-mask-comparison.png, job-p205-report.json, part-*.stl, job_p205.py.
