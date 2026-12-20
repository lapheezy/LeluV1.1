# D109 — mirrored mask half with opening and SDF smoothing (partial result)

Clock start 2026-12-20T13:25:40Z. Branch `mission/vest-pendant-looks` from `24adde7f`. Vest front only; Neko, pendant and Cosmos branch untouched.

## Method used
- Loaded `lelu-vest-mask-clean.png` right half. Mirror axis = median row centre of the mask gel (px 339). Took columns 339..631 and mirrored them about x=0.
- Upscaled 8x, binary gel/void. Morphological opening with a 7 mm disc (radius 3.5 mm = 40 px at 8x).
- Signed distance field in mm, Gaussian blur sigma 10 mm, 0.5 mm level set.
- Extruded 12 mm with 6 mm rounded lips from the same field, 1.5 mm grid. Width scaled to 405.0 mm, centred on x=0.
- Symmetry check: boundary vs its mirror, max deviation 0.0 mm (limit 0.2 mm) — pass.
- One watertight body: 186,716 faces, 0 boundary / nonmanifold / zero-area, 1 STL component, 2,096 debris faces dropped. Bbox 405.0 x 460.65 x 12.0 mm.

## Hole count kept
- 5 holes (areas 582.8 x 2, 2620.0 x 2, 3645.5 mm2). The 7 mm opening plus 10 mm blur closed the other small holes of the right half and broke the thin bands, so the level set split into 3 outer islands (top left, top right, bottom). Only the largest island was kept.

## What still does not match the photo
- The result is not a vest: it reads as a crown and a lower band with 5 holes. The opening and 10 mm blur cut the thin bands of the mask, so the top shoulder pieces separated from the lower body.
- The mask's right half is not a clean half of a symmetric vest (the photo is worn skewed), so mirroring it gives twin shoulder spikes and a wide solid centre block.
- No hardware. Flat lime colour; small shading ticks on the lips at zoom.
- Clock ran over by about 7 minutes (two extra runs to fix the mirror axis and disc radius).

## Slowest step
The 8x opening, blur and 1.5 mm mesh build: about 2.2 minutes per run, three runs needed.
