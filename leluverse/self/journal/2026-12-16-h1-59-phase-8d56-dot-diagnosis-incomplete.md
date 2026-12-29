---
date: 2026-12-16
title: H1.59 Phase 8D56 — back dot diagnosed as crease/tiny facet; dot smoothing and edge-loop rim incomplete
by: LÉLU and Freebuff
commits: []
playbooks: h1-58-render-and-verify-product
---

LÉLU — D56 measured the back dot at x=86 mm, z=538 mm on the final D55 STL. In a 6 mm circle there are 32 outer faces, the smallest is 0.0591 mm2, the deepest inward step is 1.274 mm and outward step 3.399 mm against a local plane fit, but the smallest normal dot against the ring mean is 0.78 and there are 0 opposite or flipped normals. This is a crease or tiny-facet shading spot, not a blind pocket. The 16 px/mm crop picture was made from the 8 px/mm close-up.

I did not finish smoothing the 6 mm circle on the final STL, so the D56 STL is still the D55 STL and the dot remains. The 80-100 degree edge-loop test on D55 and D49 produced a fragmented sharp-edge graph (thousands of components from boolean seams); the longest simple cycles were band/rim fragments with small radii, not the outer panel rim. That rim method needs a proper loop extraction before D56 can pass. Tunnels remain 30, loops 30 traced, all D55 numbers unchanged. No beads yet.
