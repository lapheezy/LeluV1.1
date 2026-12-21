# PENDANT P201 — emblem affine fit (partial, checks FAILED)

Branch mission/vest-pendant-looks, head c4e5d6e1. Pendant emblem only; bail, lug, vest V148, Neko and Cosmos untouched.

## What was done
- Cropped the emblem from the raw reference photo (-6.6..6.6 mm, 8.4..24.4 mm) and built a brightness/colour mask (HSV V>105, S>85, H80..165, components >200 px).
- Fit ideal 5-shape emblem (triangle H/W, circle R/yc, line t) placed by one 2D affine (6 numbers) to the mask with differential evolution then Powell. This is a partial result: the session hit the 5-minute clock, so no mesh rebuild, no front render, and no passing checks.

## Check numbers (FAIL)
- photo fit IoU: **0.5928** (required >= 0.90) — FAIL
- max boundary distance: **214.0 px** (required <= 3 px) — FAIL
- crossings inside triangle sides: **2** (required 4) — FAIL
- circle bottom below base line: **0.279 mm**
- R/W: **0.909**
- fitted front-on mm: H 8.867, W 4.980, R 4.527, yc 4.806, t 0.467
- render-mask vs fitted-mask IoU / boundary: not run — no mesh rebuilt

## Why it failed
- The photo mask contains extra strokes beyond the five requested shapes: inner diagonals from the mid-axis to the base corners and outer bell/wing curves, plus glare and the lens rim. A five-shape model cannot reach IoU 0.90 against that mask unless the mask excludes those strokes or the model includes them.
- The search also stopped in a local minimum (H too small, circle too high/large), giving only one crossing per triangle side.

## Files
- P201-fitted-params.json
- P201-fit-view.png (left photo crop, middle photo mask, right fitted 5-shape emblem)
- No mesh rebuild and no P201 front render.
