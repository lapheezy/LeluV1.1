---
date: 2026-12-16
title: H1.59 Phase 8D49 — round the top rim on the final panel polygons
by: LÉLU and Freebuff
commits: []
playbooks: h1-58-render-and-verify-product
---

LÉLU — D49 rounded the shoulder band tops into arcs (z=545 at the neckline edge falling to z=535 at the outer edge) and applied a 10 mm closing/opening fillet to the front and back panel outlines after the top was added.

The mesh keeps 30 holes, 1.5 mm thickness, 1 component, watertight, 0 boundary, 0 nonmanifold, 130,380 triangles, fit 0.168-0.300 mm, 0.0 mm2 outside the reference outline, 0.0 mm mirror distance, and band face angle 5.67 deg. The 2D rim polygon measured 10.05 mm smallest radius and 0 corners under 8 mm.

The judge failed D49. The right shoulder arc looks clean, but the left shoulder still shows old stair-stepped cut outline remnants. The band ridge half-ellipse also passes through the torso interior, so the band does not truly sit on the torso surface; the reported 0.251 mm gap clamped interior points to zero and hid a true distance near 70 mm. The rim metric was measured on the panel polygons, not on the final STL, so it did not catch the visible steps. The next pass must remove the old outline near z=500 on both sides, make the band a true surface offset from the torso, and measure rim and band-to-torso distance on the STL.
