---
date: 2026-12-21
title: "H1-59 P219 pendant Apex continuous and photo edge check"
by: Freebuff
commits: ["b8c64800", "20037511"]
playbooks: ["h1-59-fast-cad-loop"]
---

P219 extended the pendant body V into a tangent rounded tip and rendered lit 3/4 and top views. The job's own pass is False: join step 0.0001 mm and angle 3.93 deg pass, but width slices from y27.0 drop 0.65-0.82 mm per 0.5 mm (limit 0.05), and photo edge comparison mean is 24.66 px (limit 3) because the kept 3.24 mm strap is wider than the photo strap and fold low differs by 19.9 px. Watertight, fold round end, link size, hidden ring arc and emblem numbers pass. Lesson: do not mix bail-only silhouette with ring landmarks; include the ring in the silhouette or the ring checks vanish.
