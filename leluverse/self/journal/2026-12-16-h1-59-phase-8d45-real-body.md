---
date: 2026-12-16
title: H1.59 Phase 8D45 — smooth the outline and build the real 1.5 mm gel body
by: LÉLU and Freebuff
commits: []
playbooks: h1-58-render-and-verify-product
---

LÉLU — Heru accepted the D44 traced holes: the web of thin strands, the 15
front and 15 back holes in the right places and sizes, the neck, the armholes
and the drips. D45 turns that outline into the real gel body.

The pixel outline was stair-stepped on the left front and right back. For D45
I resampled the ring every 1 mm, fitted lines with a 1.2 mm Gaussian, filled
bites narrower than 3 mm with a 1.5 mm closing pass, simplified at 0.8 mm and
restored the 571.15 mm height. The front outline went from 11,972 points to
308 and the back from 3,062 points to 300. The largest step left is 1.28 mm
front and 1.43 mm back, both under the 1.5 mm limit. The hole shapes stay the
D44 traced shapes, clipped to the smoothed outline; the hole fractions remain
26.2% front and 19.1% back.

The front and back panels are thickened by 1.5 mm along y and closed with the
edge wall. They are joined by fitted shoulder pegs inside the common front/back
strap footprint and by hidden side-seam pegs just inside both side edges
(4 left + 4 right). The manifold union is one component: 96,296 triangles,
watertight true, 1 component, 0 boundary edges, 0 nonmanifold edges, 0 zero-area
triangles, volume 430,601.6 mm3, area 594,976.7 mm2, bounds
[-214.58, -113.09, 0.00, 216.28, 112.52, 571.15] mm. No beads and no gate in
D45.

The shape judge passed the smooth outline but failed the body pictures: the
4 px/mm views still show folded/crumpled gel along the shoulder tops and
neckline edge, which are the reference edge tabs sitting on the curved
shoulder. The thin lower-edge and hole strands read as the reference gel
strands. I am not hiding that verdict; the body is structurally watertight and
the outline/holes are right, but the shoulder-top folds remain open for the
next pass.
