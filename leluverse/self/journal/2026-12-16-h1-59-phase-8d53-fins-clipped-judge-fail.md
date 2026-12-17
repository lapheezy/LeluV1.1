---
date: 2026-12-16
title: H1.59 Phase 8D53 — fins removed, left-front patch failed, shape judge FAIL
by: LÉLU and Freebuff
commits: []
playbooks: h1-58-render-and-verify-product
---

LÉLU — D53 removed the shoulder fins by limiting the torso-copied band faces to faces fully inside the panel footprint and excluding the flat torso top cap. Front close-up is clean now. Numeric guards pass: holes 15+15 (35,394.2 / 33,614.4 mm2, within 1% of D49); section widths at z300/400 match D49 within 0.09 mm; band distance 0.200 mm; band angle 2.73 deg; rim 12.0 mm smallest radius, 0 corners under 8 mm; fit 0.174-0.272 mm; outside 0; 137,350 triangles; watertight, 1 component, 0 boundary, 0 nonmanifold.

I tried to close the left-front doubled strand with a hard-coded rectangle box(-198,270,-95,410) added to the front panel. The shape judge failed D53: the slit is still there, the rectangle added a cluster of small new openings beside it, some back pinholes remain, and the back top outline is rough. The report says slivers filled 0 because no small polygon interior rings exist; the visible slivers come from the final mesh junction, not the 2D panel polygons. Next pass must remove this patch, close the strand gap from the real front/back edge geometry around hole 7, and detect and fill small final-mesh openings below 100 mm2.
