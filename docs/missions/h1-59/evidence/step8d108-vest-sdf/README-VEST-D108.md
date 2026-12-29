# D108 — front gel panel from the mask via a smoothed signed distance field

Clock start 2026-12-20T13:16:13Z. Branch `mission/vest-pendant-looks` from `d10b010a`. Vest front only; Neko, pendant, Cosmos branch and old evidence folders untouched.

## Method
- Loaded `lelu-vest-mask-clean.png` right half (the full front mask), upscaled 8x nearest, binary gel/void.
- Signed distance field in mm: distance inside gel minus distance outside (0.6923 mm/px at full size, 0.0865 mm/px at 8x).
- Smoothed the field with a Gaussian blur of sigma 4 mm (about 8 mm of smoothing).
- Took the 0.5 mm level set of the smoothed field. That gave 3 outer contours (one main body plus two small islands) and 14 holes.
- Kept the main body and all 14 holes; no hole was added, removed, moved or resized. Scaled the whole panel so the widest point is 405.0 mm.
- Extruded to 12 mm with a 6 mm rounded lip from the same distance field (height = sqrt(6^2 - (6 - d)^2)).
- One watertight body: 218,540 faces, 0 boundary / nonmanifold / zero-area, 292 debris faces dropped, 1 STL component. Bbox 405.0 x 538.72 x 12.0 mm.
- Wet render on mid-grey: dark green near the lips and in thin gel, bright highlight on bands and lips, edge glow.

## Hole count kept
- 14 holes from the level set. None vanished. The mask's hardware/slit contours stay filled as part of the gel, as in the mask.

## What still does not match the photo
- The mask is a skewed silhouette: the left shoulder sits higher and the right side lower, so the panel is not symmetric.
- Sharp spikes remain at the shoulder tips and armhole corners; the 8 mm field smoothing rounds the lips but not these long points.
- No hardware: no sternum module, chest discs or waist buckles (the brief asked for the mask shape only).
- Colour is still flat yellow-lime; dark thin-gel shading shows only near the lips, not across whole thin strands.
- Small shading ripples on narrow strands at 7 px/mm zoom.

## Slowest step
The 8x distance field and the 1.5 mm mesh build with 218k faces (about 2.5 minutes per full run; the report json was written in a short follow-up because of a variable-name bug after the pictures were saved). Clock ran over by about 2 minutes.
