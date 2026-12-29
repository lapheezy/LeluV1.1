---
date: 2026-12-21
title: "H1-59 P208 pendant emblem: P206 plus lower-corridor delta and straight vertical top (failed check)"
by: Freebuff
commits: ["f4c35c4e", "214a1c96"]
playbooks: ["h1-59-fast-cad-loop"]
---

P208 kept the accepted P206 sharp emblem and added only the photo-mask delta inside three 0.8 mm lower triangle corridors, plus a straight rebuilt top 1.2 mm of the vertical centre band. The render, job and STL files are committed as f4c35c4e; the report is 214a1c96. The job reports pass False: width widening outside corridors is 0.0 mm, P206 preservation 1.0, added pixels outside corridors 0, junction gaps 0.0, vertical top straightness 0.0092 mm, edge ramp 1.193 px, mirror symmetry 0.04393 mm, watertight True, margin 2.35 mm and glass luminance 7.4 pass; lower-side straightness 1.7281 mm fails, vertical top width deviation 0.6779 mm fails because the apex merges with the vertical band in the check, and IoU 0.9399 misses 0.94 by 0.0001. Next time: straighten the kept lower-side delta before union, isolate the vertical width check from the triangle apex, and recheck IoU rounding.
