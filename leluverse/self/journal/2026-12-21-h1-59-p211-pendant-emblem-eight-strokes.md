---
date: 2026-12-21
title: "H1-59 P211 pendant emblem from eight exact strokes (failed: openings 15)"
by: Freebuff
commits: ["7b02cf95", "7edf5e42"]
playbooks: ["h1-59-fast-cad-loop"]
---

P211 built the pendant emblem from the eight stroke numbers in pendant-emblem-p211-geometry.md. Widths 0.4126 mm, straightness, junctions, circle and watertight checks pass. It fails: openings 15 instead of 7, mirror symmetry 0.11788 mm over 0.05, and photo IoU 0.2888 because the straight geometry differs from the bowed photo strokes. Next time: check why unions create 15 openings and whether the target drawing's 7 openings come from treating the circle and inner shapes as filled cutouts.
