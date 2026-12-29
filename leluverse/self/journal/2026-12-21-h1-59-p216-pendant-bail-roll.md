---
date: 2026-12-21
title: "H1-59 P216 pendant bail roll (failed silhouette IoU and hole share)"
by: Freebuff
commits: ["1161ddef", "62043f07"]
playbooks: ["h1-59-fast-cad-loop"]
---

P216 fixed the body apex to one narrow solid point (removing side spikes), set the bail fold to outer radius 1.275 mm, 0.50 mm gap and 0.45 mm lowest point above ring centre, moved one chain link in front of the strap face, and added shaded 3q/top views and a silhouette overlay. Honest checks fail: ring hole background share 0.34 (<0.35) and silhouette IoU 0.378 (<0.90). The job inherited P215 checks and printed pass True; it was not edited to fake a pass, and the README records pass False. Next: thin the copper behind the ring hole and match the bowed photo strap silhouette or reset the overlay mask region.
