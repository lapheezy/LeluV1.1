---
date: 2026-12-21
title: "H1-59 P213 clean-outline symmetric pendant emblem"
by: Freebuff
commits: ["dbba3a7e", "bb125ec2"]
playbooks: ["h1-59-fast-cad-loop"]
---

P213 kept the P212 numbers and fixed the outline quality. It unioned 2D polygons, used a 1440-segment circle (chord error 0.00001 mm), stopped spline-smoothing the emblem outline, and rendered with 4x mask supersampling. Job pass is True. Symmetry 0.0, straightness 0.0, widths 0.4126, junctions 0.0, margins and watertight pass; worst clean straight-edge ramp 1.249 px at 40 px/mm. Openings 12 and IoU 0.4299 are report only. Junction ramps are report only. The job took 184 s because the edge-ramp sampler was changed three times; next time sample clean edges with a one-sided scan from the stroke centre and avoid junction-adjacent points.
