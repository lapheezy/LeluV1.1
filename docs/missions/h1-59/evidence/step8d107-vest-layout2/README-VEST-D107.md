# D107 — front gel panel from layout-d107.json only

Clock start 2026-12-20T13:08:07Z. Branch `mission/vest-pendant-looks` from `6ca59ced`. Vest only; Neko, pendant, Cosmos branch untouched. No mask, no net json, no old panel used.

## Built from `layout-d107.json`
- Outline: right half mirrored about x=0, one smooth closed periodic cubic B-spline. Layout max x is 200 (400 mm), so all x are scaled by 405/400 = 1.01578 to give exactly 405.0 mm gel width.
- 6 right-half holes mirrored to 12, cut exactly as given (centre, rx, ry, rotation). No hole moved, no hole shrunk. All 12 voids are present.
- 14 drips (7 right mirrored): smooth taper from the hem to a bulbous tip (bulb radius 0.6 x root width) at the given x, root width and length.
- Panel 12 mm thick, 6 mm lip radius, 1.5 mm surface grid, 1.2 mm boundary spacing. Lips are smooth at 7 px/mm zoom.
- Rounded hardware at given positions: sternum module 38 x 96, two chest discs r 19, two waist buckles 24 x 48.
- Watertight: gel body 176,484 faces, 0 boundary / nonmanifold / zero-area; 6 STL components (1 gel + 5 hardware), all watertight. Bbox 405.0 x 425.46 x 21.09 mm.

## What still does not match the photo
- Holes read as 3 rows of 4 round circles, not organic strands of different shapes and sizes.
- Outline still reads as a bat shape: the shoulder strap points make two wide rounded lobes with a notch at the centre top; the photo has narrow straps and a deep V scoop.
- Sternum module renders as a plain black rectangle; buckles are black squares that stick out past the side edge (given x=176 is outside the outline at y=150, which is about x=164).
- Drips are smooth with bulb tips, but they are short and fat with wide gaps; the photo has longer, thinner drops.
- Colour is flat yellow-lime with little dark thin-gel area; hardware has no detail.

## Slowest step
The 1.5 mm heightfield build and render (32 s total). No watertight repair pass was needed this time.
