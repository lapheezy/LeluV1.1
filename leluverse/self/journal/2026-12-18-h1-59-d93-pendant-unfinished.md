---
date: 2026-12-18
title: H1-59 D93 copper-bezel pendant unfinished
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# D93 — pendant unfinished

Clock start 2026-12-18T18:10:41Z. The run went over the 5-minute limit. The first script failed a manifold boolean check because the teardrop extrusion was not a volume; I simplified the outline and ran once more. The second run finished in 0.28 s (slowest step: the failed first boolean attempt), but the checks failed: 4 components instead of 2, the body component has 191 non-manifold edges, and only 2 of the 4 back pads merged. The bezel is watertight and the bail bore is a clear through-hole. I did not open the pictures. No further retry was made.
