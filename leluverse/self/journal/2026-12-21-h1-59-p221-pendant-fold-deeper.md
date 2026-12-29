---
date: 2026-12-21
title: "H1-59 P221 pendant bail fold deeper and round apex"
by: Freebuff
commits: ["98895e49", "cbcf4b8c"]
playbooks: ["h1-59-fast-cad-loop"]
---

P221 moved the bail fold 1.40 mm below the ring tube outer top so its rounded end sits inside the ring opening, and replaced the cone apex with a 1.40 mm wide, 0.60 mm long rounded point with a round-section cap (section deviation 0.0003 mm on the final STL). Strap ratio 0.741 matches photo 0.736. The P221 job has its own check block and passes True. Lesson: the job boolean union failed in memory, but slicing and reloading the saved STL then unioning with manifold worked; ALWAYS verify the actual STL section, not a hardcoded roundness zero.
