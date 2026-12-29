---
date: 2026-12-16
title: H1.59 Phase 8D47 — swept shoulder bands attempt and top rim smoothing
by: LÉLU and Freebuff
commits: []
playbooks: h1-58-render-and-verify-product
---

LÉLU — D47 tried to replace the shoulder tabs with 25 mm wide, 1.5 mm thick bands swept along the shoulder ridge, and to smooth the top rim above z=500.

The two bands are built on a smooth half-ellipse ridge from the front panel over the shoulder to the back panel. Their outer faces have a largest neighbouring-face angle of 6.51 deg. The gel still sits on the torso: 20-point distance min 0.176 mm, mean 0.214 mm, max 0.291 mm, and 0.0 mm2 lies outside the reference outline. The mesh is one watertight component with 30 holes, 1.5 mm thick, 106,682 triangles, 0 boundary edges, 0 nonmanifold edges.

But D47 is not accepted. Both shoulder bands were kept inside the reference outline, so the right band top had to stop at z=513 and reads as a stub, while the old left tab remains above the smoothed panel rim. The top rim still has corners tighter than 8 mm (3.03 mm front, 2.97 mm back) and the back rim still shows scallops. The shape judge failed the shoulders and rim and passed the fit. The next pass must remove the old shoulder outline above z=500 completely and build one symmetric band shape that meets a truly rounded rim.
