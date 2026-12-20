# D106 — front gel panel from the given layout (no mask, no net)

Clock start 2026-12-20T12:49:44Z. Branch `mission/vest-pendant-looks` from `2d099bd4`. Vest only; D96, D103, D104, D105 and pendant untouched. Mask and net json not used.

## Built from `layout-d106.json` only
- Outer outline: right half mirrored about x=0, closed periodic cubic B-spline through the given points (deep scoop neck, shoulder straps, armhole, tapered waist, hem). Layout outer max x is 205 (410 mm), so all x coordinates are scaled by 405/410 = 0.9878 to give exactly 405.0 mm gel width.
- 18 right-half holes mirrored to 36, smooth ellipses with given centre, radii and rotation. Hole centres never moved. Each hole was shrunk (uniform factor on rx, ry) until every band to the outline, the sternum pad and other holes is at least 14 mm. Factors: H01 0.82, H02 0.30, H03 0.30, H04 0.35, H05 0.55, H06 0.30, H07 0.30, H08 0.56, H09 0.31, H10 0.77, H11 0.46, H12 0.49, H13 0.40, H14 0.50, H15 0.30, H16 0.30, H17 0.93, H18 0.30. The given layout overlaps many holes, so most had to shrink hard.
- 14 drips (7 right mirrored): taper from the hem to a bulbous tip (bulb radius 0.6 x root width, about 1.2 x root width across) at the given x, root width and length.
- Panel: 12 mm thick, 6 mm lip radius, 1.7 mm surface grid with 1.2 mm boundary spacing; no grid ripple seen at 6 px/mm zoom.
- Hardware bodies at given positions: sternum pad 46 x 120, two chest discs r 20, two waist buckles 26 x 52.
- Watertight: gel body 163,324 faces, 0 boundary / nonmanifold / zero-area; 6 STL components (1 gel + 5 hardware), all watertight. Bbox 405.0 x 419.83 x 20.92 mm.

## What still does not match the photo
- Outline reads as a bat shape: the given shoulder strap points make very wide rounded shoulder lobes and a shallow waist taper. That is the layout as supplied.
- Because the supplied holes overlap, they shrank to small ovals or thin slits; the big organic holes of the photo are gone.
- H06 and H07 sit partly inside the sternum pad zone and are filled by the solid pad.
- Sternum pad renders as a plain black rectangle (box, not rounded); buckles are flat rectangles and stick out past the side edge as black squares.
- Drips bunch together and some roots touch; their tips are smooth bulbs but the drips are shorter and fatter than the photo's long thin drops.
- Colour is flat yellow-lime with little dark thin-gel area; hardware has no detail.

## Slowest step
Watertight mesh: the heightfield at 1.7 mm left 5 nonmanifold edges at boundary pinch points; fixed by a rebuild loop that cuts a 2.2 mm disc at each bad vertex (one extra pass). Clock ran over (edits stopped 12:55:46Z).
