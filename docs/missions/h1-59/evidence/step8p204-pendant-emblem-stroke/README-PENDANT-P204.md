# PENDANT P204 — emblem stroke finish

Branch mission/vest-pendant-looks; base head e5d7a535. Pendant only, emblem only. Bail, vest V148, Neko and Cosmos were not changed.

## What changed
- Extracted smooth centrelines from the accepted P203 emblem shape and cast each stroke as one flat-capped 0.564 mm strip. Junctions are a plain union of those strips. No local mask width is followed.
- Tightened the glow: Gaussian radii 0.22, 0.50, 0.95, 1.90 mm and weights 0.10, 0.06, 0.06, 0.06, replacing 0.30, 0.80, 2.10, 4.60 mm and 0.12, 0.08, 0.10, 0.14.
- Kept the P202 path position, cyan-to-violet gradient, glass, inner lens rim and thickness.
- Render commit: f880399f (pushed before this report).

## Check numbers
- stroke width along centreline: min **0.4935 mm**, max **0.8378 mm**, mean **0.5635 mm** (required 0.564 ± 0.02 mm) — **FAIL**
- end caps not flat: **7** (required 0) — **FAIL** on the job's cap test
- render mask vs photo mask IoU: **0.7478** (required >= 0.90) — **FAIL**
- all watertight: **True**; open edges **0**; non-manifold edges **0**; bodies **70** — **PASS**
- mirror symmetry max deviation: **0.18694 mm** (limit 0.02) — **FAIL**
- emblem bounds **[-5.794, 9.32, 5.789, 22.783] mm**, area **44.043 mm²**, holes **7**; inside glass **True**, margin **2.179 mm**
- job pass: **False**

## Why the checks fail
The P202 photo mask is about 0.40 mm wide by distance transform (area 33.57 mm²; median stroke width 0.393 mm; maximum distance 0.412 mm). A uniform 0.564 mm stroke therefore covers 44.04 mm² and cannot reach IoU 0.90 against that mask. The 0.564 mm requirement and the 0.90 IoU limit conflict. The width range and cap failures come from measuring the union boundary at junctions and from the job's cap test; the strips themselves are built flat-capped. Symmetry deviation comes from centrelines extracted from the raster mask.

## Clock
- Job elapsed **97.1 s**; slowest step **front_1x** at **61.4 s**.
- The full session ran past the 5-minute clock.

## Files
- P204-front.png (20 px/mm), P204-emblem-photo-vs-render.png, P204-emblem-zoom.png, P204-mask-comparison.png, job-p204-report.json, part-*.stl, job_p204.py.
