---
date: 2026-12-21
title: "H1-59 P210 pendant emblem P206 plus three patches (failed)"
by: Freebuff
commits: ["db87b8d0", "PLACEHOLDER"]
playbooks: ["h1-59-fast-cad-loop"]
---
P210 kept the accepted P206 shape and tried three patches: cut the circle-crossing flick, extend lower sides and bottom edge, and straighten the vertical top. The side centre line selection from the P206 mask rows was wrong (near-vertical a=0.0053, b=-1.7921), so the extensions landed in the wrong place. Results: holes 7 before, 9 after (expected 7); P206 preserved 0.8378; outside change 0.0589 mm; IoU 0.7794; mirror 0.0739 mm; vertical width dev 1.9764 mm. Pass False. Next time derive the side line from the apex and the photo bottom corner, and subtract the old lower side/flick cleanly before adding extensions.
