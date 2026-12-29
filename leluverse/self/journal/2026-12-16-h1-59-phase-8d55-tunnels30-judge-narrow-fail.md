---
date: 2026-12-16
title: H1.59 Phase 8D55 — Euler tunnels 30, 30 traced loops, rim method and back dot fail judge
by: LÉLU and Freebuff
commits: []
playbooks: h1-58-render-and-verify-product
---

LÉLU — D55 fixed the topology that the D54 loop table hid. Euler test on the final STL: V 74,682, E 224,220, F 149,480, tunnels (2 - V + E - F)/2 = 30. Root cause: front holes F11 and F12 were open notches (front panel had only 13 tunnels) and the 8 seam pegs added 7 handles. F11 and F12 edges are trimmed 0.3 mm inside the reference outline so both close as real holes, and one seam bridge replaces the 8 pegs. Band material that covered traced holes B11 and F14 was removed with exact hole prisms. The final STL loop audit now lists 30 loops, all 30 traced, 0 extra, 0 filled; F11 and F12 are present and B11 is 811.03 mm2 vs 811 traced (1% tolerance). F7/F8 strand is 19.99 mm.

Other numbers: holes 35,368.5 front / 33,614.4 back vs D49 35,353 / 33,614.4; STL section widths at z300/400 match D49 within 0.09 mm; band distance 0.200 mm; band angle 2.73 deg; fit 0.174-0.284 mm; outside 0.0 mm2; 149,480 triangles; watertight, 1 component, 0 boundary, 0 nonmanifold, 1.5 mm thick. Fins gone, front clean, back top smooth, right tab rounded.

Shape judge verdict: FAIL (narrow; numeric topology passes). Two blockers: the rim was measured on a final STL xz projection top chain, not the requested edge loop between skin faces and 1.5 mm thickness faces; and the 8 px/mm back close-up still shows a small dark dot at about x=86, z=538 between the left holes. Euler count proves the dot is not a through-tunnel, but the picture is not fully clean. Journal notes report metadata was updated after the judge read it.
