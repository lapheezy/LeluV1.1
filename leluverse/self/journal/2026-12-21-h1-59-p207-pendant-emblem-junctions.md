---
date: 2026-12-21
title: "H1-59 P207 pendant emblem threshold union and eight features (failed)"
by: Freebuff
commits: ["fdd75645"]
playbooks: ["h1-59-fast-cad-loop"]
---

P207 tried the three-threshold photo mask union and eight fitted named features with clean junction intersections. The fit corridors included junction and neighbouring stroke points, so residuals are 0.64-0.80 mm and widths came out too thick; the union grew strokes by 0.1473 mm, IoU is 0.4557, and the edge ramp is 2.541 px. Render, job and images are committed as fdd75645 with pass False. Next time: restrict each corridor to its own stroke points away from junctions, limit union growth to 0.03 mm, and keep the P206 sharp band method as the base.
