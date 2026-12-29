---
date: 2026-12-21
title: "H1-59 P205 pendant emblem clean fit (failed check)"
by: Freebuff
commits: ["97688c7e", "657cf1c2"]
playbooks: ["h1-59-fast-cad-loop"]
---

P205 tried to build the pendant emblem from least-squares fitted lines and one true circle fitted to the P203 path, instead of extruding a raster mask. The job is committed with the render first (97688c7e) then the report (657cf1c2). It fails: unnecessary extra strokes were fitted in wrong places, the top is a thick wedge, some hooks do not match, the width check near flat ends reports 0.04 mm, two caps fail the cap test, and centreline vs P203 path is mean 0.0814 mm / max 0.7816 mm. The five required fit residuals pass (all <= 0.04 mm), symmetry and watertight pass. Next time: fit only the real strokes with correct grouping and sample width away from flat ends.
