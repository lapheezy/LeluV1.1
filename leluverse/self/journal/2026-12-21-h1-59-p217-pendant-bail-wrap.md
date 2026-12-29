---
date: 2026-12-21
title: "H1-59 P217 pendant bail wrap attempt (pass False)"
by: Freebuff
commits: ["15bc9709", "f304d126"]
playbooks: ["h1-59-fast-cad-loop"]
---

P217 widened the bail strap to 3.24 mm (0.80 of ring OD), set the fold roll outer radius 1.275 mm with 0.50 mm ring gap and 0.45 mm lowest point above ring centre, made the apex a 0.90 mm rounded dome, and cut the chain to 4 links. The job now contains its own P217 checks and correctly reports pass False because the ring-top visible arc and silhouette edge offset were not measured cleanly. Blender-style shaded views are still simple orthographic triangle renders. Next: measure the visible top arc in the front render and compute edge offsets from an actual bail-only silhouette against the photo copper edge.
