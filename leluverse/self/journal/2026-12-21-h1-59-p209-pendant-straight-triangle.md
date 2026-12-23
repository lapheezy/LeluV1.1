---
date: 2026-12-21
title: "H1-59 P209 pendant straight triangle (failed check)"
by: Freebuff
commits: ["3732041d", "1d4b8b74"]
playbooks: ["h1-59-fast-cad-loop"]
---

P209 kept the P208 circle, crossbar, inner slants and straightened vertical top, and rebuilt only the outer triangle as three straight bands. The job is committed with the render first (3732041d) then the report (1d4b8b74). It fails: unnecessary old pixels filled the holes, corner and bottom-width measurement were wrong, lower-side straightness is 0.10/0.12 mm, vertical-top width check is polluted by the triangle cap, and photo IoU is 0.3652. Next fix: derive corners and widths from clean photo band points with correct geometry, keep holes, and run the checks on the final silhouette.
