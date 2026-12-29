# D103 — wet gel look on the existing h1-58 / D96 vest geometry

Clock start 2026-12-20T12:28:17Z. Branch `mission/vest-pendant-looks` from `96ce3ef4`. Vest only; pendant untouched.

## Source geometry (not rebuilt)
- Checked commit `567ddb20` (D94) and the evidence folders: **D94 is the pendant only. There is no `step8d94-vest/` folder and no D94 vest geometry in this repo.**
- Checked the existing vest pieces the brief named:
  - `docs/missions/h1-58/models/vest.glb` is a 147-part part list of the old h1-58 web (not one gel body).
  - `step8d85/vest-moulded-d85.stl` is one watertight 405 mm body, but renders as torn shards (bad surface).
  - `step8d97-vest-web/vest-web-d97.stl` is a thin tube lattice, not a gel vest.
  - `step8d96-vest-looks/vest-gel-d96.stl` is the clean h1-58 outline gel vest: deep scoop neck, shoulder points, hole layout, fat drips with bulb tips, open sides and back. Used this unchanged as the D103 geometry.
- No builder was written for the shape. `job_d103.py` loads the D96 STL and only renders it.

## What changed: look only
- Deep green translucent base `[44,128,26]`, alpha 0.90.
- Transmission glow where the thick gel faces the light.
- Broad wet sheen and a tight lip highlight (specular on bands and hole rims).
- Grazing edge glow (rings around hole lips and drip edges).
- Mid-grey background `[105,108,102]`.
- Four pictures: front, three-quarter, top, front beside the reference at the same height.

## Geometry saved
- `vest-gel-d103.stl` (copy of D96 source, sha in report): 5700 faces, watertight, volume 1,408,512 mm³, bbox 406.0 x 440.38 x 222.26 mm (width 406 mm, near the 405 mm target), 1 STL component, all watertight.

## What still does not match the photo
- Surface is faceted; no smooth fused gel skin like D101.
- Holes are regular ovals, not organic strands with varying wall thickness.
- No declared hardware: no chest discs, sternum module/light, waist buckles.
- Drips are fatter and blunter than the photo's long thin teardrops.
- Top view is a thin arch; it shows the open back/sides but not a wide shoulder/neck plan.
- Colour is still greener and flatter than the yellow-lime photo.

## Slowest step
First run on D85 (227k faces) took 57 s and rendered torn shards; D96 run took 2.6 s. Finding a usable source inside the clock was the slowest part.
