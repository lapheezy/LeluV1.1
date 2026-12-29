---
date: 2026-12-18
title: H1-59 D75 perspective-fit reference check; accepted top view kept, no geometry change before 5-minute cutoff
by: Buffy
commits: []
playbooks: [h1-59-fast-cad-loop]
---
D75 restarted from the accepted D71 STL `docs/missions/h1-59/evidence/step8d71/vest-moulded-d71.stl` (sha256 `6f34b001f018a6b47b9eea6b1d9f921dcfb25311fc31c0f91925aa244f310202`) with a hard 5-minute clock, visible from start 2026-12-18 00:22:49 in `docs/missions/h1-59/evidence/step8d75-fast/clock-d75.log`.

First I tested the photo perspective question. I fitted each reference silhouette to the model with OpenCV ECC (affine and homography), starting from a bounding-box scale. Front: original bbox row error was 58.5 mm max / 18.62 mm mean; affine fit gave 78.0 mm max / 17.95 mm mean; homography gave 182.0 mm max / 18.65 mm mean. Back: original 220.5 mm max / 26.41 mm mean; affine 219.0 / 26.04 mm; homography 220.0 / 26.05 mm. So perspective/affine fit changes the mean only slightly and does not remove the max error. The remaining front/back outline mismatch is mostly real model shape difference (shoulders, arm openings, side bumps, drip fingers), not only photo perspective. The back photo is worn narrower, but a scale-only fit does not close the gap.

I kept the accepted top view exactly: 405 mm width, 54 mm neckline, 0.125 mm mirror row error at 8 px/mm. I did not cut any region that changes the top-view outer outline. The blocked regions from D74 are reported with mm and `top_xor_mm2`: front arm/side pair x 139..179 mm, z 180.5..232 mm (318.75 mm2 top change); back center drip x -25..42 mm, z 29.5..122.5 mm (1221.44 mm2); back lower side x +-166..203.5 mm, z 9..93 mm (324.5 mm2); back mid drip x +-46.5..91 mm, z 59..109.5 mm (237.69 mm2); front shoulder/arm x +-174..203.5 mm, z 356..423.5 mm (530.62 mm2).

At the 5-minute cutoff no z-only arm-opening or drip-hem fix had been built and validated, so D75 keeps D71 geometry and the STL is byte-identical to D71. D71 gate PASS, consistency PASS, GLB and 3MF are carried forward; STEP skipped. Pictures and perspective difference maps are in `docs/missions/h1-59/evidence/step8d75-fast/`.

What still fails: front outline error remains 58.5 mm max / 18.62 mm mean and back remains 220.5 mm max / 26.41 mm mean. The next step is a z-only or internal-depth edit (preserve x and y of the outer surface) validated against the exact top-view mask, or permission to change the top outline at those reported rows.
