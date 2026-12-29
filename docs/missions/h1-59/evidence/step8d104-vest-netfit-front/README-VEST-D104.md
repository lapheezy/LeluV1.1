# D104 — front gel panel from the saved h1-58 net layout

Clock start 2026-12-20T12:34:00Z. Branch `mission/vest-pendant-looks` from `de6f3d3e`. Vest only; pendant untouched.

## Data read
- `docs/missions/h1-58/reference/lelu-vest-net.json`: 25 junctions, 152 bridges, 41 saved strands, 18 bays. **The 152 bridges are unconnected 0.8-7.7 mm skeleton fragments and there is no junction coordinate list**, so they cannot be swept as strands directly.
- `lelu-vest-profile.json` and `lelu-vest-profile-1pct.json`: vest silhouette widths along height (not individual strand widths).
- `lelu-vest-mask-clean.png` right half: the saved net gel/void layout with real band widths. Used this for the panel layout, with a Gaussian contour smooth (sigma 2.2 px).

## Built
- Front panel only: one fused gel skin, 12 mm thick, rounded edge radius 7.5 mm, 13 real holes, organic band widths (clamped 8-40 mm by distance to nearest void), bent round the torso with the D96 front curve, scaled to 405.0 mm gel width.
- Sternum module pad and two chest disc pads placed at the net contour centres (mask contours 29, 49, 43), dark material.
- 4 bodies, all watertight, 0 boundary / nonmanifold / zero-area; 4 STL components all watertight; bbox 413.61 x 517.4 x 113.71 mm (pads slightly exceed the 405 mm gel width).
- Front picture on mid-grey, wet green shader, beside the reference at the same height.

## What still does not match
- Panel edges are still ragged/stepped (3 mm grid + pixel mask), and small tears show at the sides.
- Large solid slab in the centre: the mask has no hole under the sternum module.
- Chest discs are too high and the right disc sits on the edge; the module pad is a plain rectangle.
- No waist buckles, no shoulder straps/back panel yet (front panel only).
- Drips are short and jagged, not the long smooth teardrops in the photo.
- Colour still brighter green than the yellow-lime photo.

## Slowest step
Reading net.json and finding that its bridges are disconnected; then building and checking the panel (two runs, 9-10 s each).
