---
date: 2026-12-18
title: H1-59 D76 option 2 top view fixed; z-only tests kept out because front max did not fall
by: Buffy
commits: []
playbooks: [h1-59-fast-cad-loop]
---
D76 started at 2026-12-18 00:32:59 with a 5-minute clock (`docs/missions/h1-59/evidence/step8d76-fast/clock-d76.log`). The accepted top view stayed fixed: 405 mm width, 54 mm neckline, 0.125 mm mirror row error at 8 px/mm, 0.0 mm2 top-mask change for every kept candidate.

I tested local z-only edits one at a time. Raising the outer drip fingers by 20 mm kept the top mask exactly unchanged and improved back max from 220.5 to 214.5 mm, front mean 18.62 to 18.40 mm, back mean 26.41 to 25.93 mm. Front max stayed 58.5 mm, so the edit did not pass the all-four check and was reverted. Raising the fingers by 35 mm worsened front max to 63.0 mm. Adding an upward z shift to the mid-height wings lowered front mean to 16.81 mm and back mean to 25.32 mm, but front max stayed 58.5 mm, so I reverted it. An x-only widening at z 112..188 mm changed the top mask by 4129.25 mm2, so I rejected it immediately.

The front max sits at z ~125..170 mm where the model outline is about +-137 mm and refpack-02 is about +-195 mm. A z-only edit can move rows, but some row in that notch stays narrow. An x change fixes the row but changes the top mask. I kept no edit. Final D76 STL is byte-identical to D71; top view unchanged. Gate and consistency from D71 carry forward; STL/GLB/3MF copied, drawing carried forward, STEP skipped.

At the cutoff the verified state is D71 geometry. What still fails: front 58.5 mm max / 18.62 mm mean, back 220.5 mm max / 26.41 mm mean. Next test needs a z-only non-monotonic remap or a different geometry method that removes the notch at z ~125..170 without changing the x-y top mask, or permission to change that top region.
