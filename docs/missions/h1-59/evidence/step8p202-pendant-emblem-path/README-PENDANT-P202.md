# PENDANT P202 — emblem copied from photo path (partial, clock ran out)

Branch mission/vest-pendant-looks, head 3cf58e1a. Pendant emblem only; bail, lug, vest V148, Neko and Cosmos untouched.

## What was done
- Cropped the emblem from the raw reference photo (-6.6..6.6 mm, 8.4..24.4 mm), thresholded cyan/violet lines by HSV (V>105, S>85, H80..165), kept the largest component and dropped the thin rim.
- Found the best vertical symmetry axis: angle 0.0 deg, axis x = 346 px after rotation, symmetry IoU 0.8825. Mirror-left construction makes the path exactly symmetric.
- Measured stroke width from the photo mask: skeleton 6060 px, area 86986 px, mean width 0.564 mm at 0.019644 mm/px (glass inset height 1378 px = 27.073 mm).
- Traced the left-half mask contours to polygons, simplified at 0.05 mm tolerance, mirrored to give 174 path points, total path length 178.365 mm. Saved as P202-path.json.
- Clock ran out before the 3D mesh rebuild and front render; no P202 mesh or render exists yet.

## Check numbers
- path/photo mask IoU (same scale, rotation removed): **0.9117** (required >= 0.90) — PASS
- max boundary distance: **20.98 px** (required <= 2 px) — FAIL (simplification of thick junctions/holes)
- mirror symmetry of built path: exact by construction; max deviation **0.000 mm** (required <= 0.02 mm) — PASS
- stroke width: **0.564 mm**
- path point count: **174**
- total path length: **178.365 mm**

## Files
- P202-path.json, P202-sym-mask.png, P202-path-mask.png, P202-mask-comparison.png
- No mesh rebuild, no front render.
