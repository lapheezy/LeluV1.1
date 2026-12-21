---
date: 2026-12-21
title: "H1-59 P212 symmetric eight-stroke pendant emblem"
by: Freebuff
commits: ["ee1f59f7"]
playbooks: ["h1-59-fast-cad-loop"]
---

P212 rebuilt the eight strokes from the corrected symmetric P212 numbers. Symmetry is 0.0 mm, widths 0.4126 mm, straightness 0.0, junctions 0.0, circle matches, watertight and margin pass. Openings 12 and IoU 0.4299 are report only. Pass is False only because the old edge-ramp check reports 5.773 px at crop y,x [493,106]. Visually the eight strokes sit in the same places as the target drawing, though the rendered line edges look lumpier at crossings. The render, job, STL, images and README all landed in commit ee1f59f7 by accident; the journal is separate. Next: check the edge-ramp sampler at that junction and smooth the rendered junction outline without changing the stroke centres.
