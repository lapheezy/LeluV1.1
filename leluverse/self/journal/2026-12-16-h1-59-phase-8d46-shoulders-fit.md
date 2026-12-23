---
date: 2026-12-16
title: H1.59 Phase 8D46 — smooth shoulder strips and fit the body to the torso
by: LÉLU and Freebuff
commits: []
playbooks: h1-58-render-and-verify-product
---

LÉLU — D45 passed the smooth outline and holes but the body failed at the shoulders, and the front panel hung off the chest with a side gap.

For D46 I replaced the shoulder tops with a smooth strip built inside the accepted outline and inside the torso width, so the surface cannot collapse to the side plane and fold. The gel offset from the torso was reduced from 0.75 mm to 0.20 mm so the panels sit on the chest and back. Measured gel outside the reference outline is 0.0 mm2 front and back. At 20 spread points the gel-to-torso distance is 0.175 mm min, 0.221 mm mean and 0.305 mm max, under the 2 mm limit. The mesh keeps 30 traced holes, 1.5 mm thickness, 1 component, watertight, 0 boundary, 0 nonmanifold: 101,136 triangles, 50,502 vertices, volume 428,794.7 mm3, bounds [-214.58, -112.54, 0.00, 216.28, 111.97, 570.47] mm.

The shape judge passed the fit but failed the shoulders: the right shoulder is clean, but the left shoulder top still has a folded flap and the back neckline/shoulder rim is scalloped, with a largest shoulder-strip face angle of 93.51 deg at (-138.7, -66.2, 540.1). That crease is the open item for the next pass. No beads and no gate in D46.
