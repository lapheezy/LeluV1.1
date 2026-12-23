---
date: 2026-12-20
title: H1-59 D105 smooth contours on the D104 front panel
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# D105 — smooth contours, same layout

Clock start 2026-12-20T12:38:30Z. Branch `mission/vest-pendant-looks` from c37df6df. Vest only; D96, D103, D104 files untouched.

## What was done
- Loaded the clean mask at 4x and fitted outer + 13 void contours to periodic cubic B-splines with <= 44 control points each (outer 40).
- Added the 70 x 110 mm rounded sternum pad and cut two vertical voids beside it; 12 mm thick, 6 mm lip radius, bent with D96 front curve, 405.0 mm wide.
- One watertight body, 81,300 faces, 1 STL component, 120 debris faces dropped. Opened front-vs-reference and the zoom of neck and lip.

## What went wrong / still missing
- Centre pad still reads as a big slab with square corner notches; side voids too wide.
- Narrow strands still ripple at the 2.5 mm heightfield grid; small tear on left neck scoop; drips short/jagged; colour brighter than photo.
- Clock ran over: three meshing attempts to get a watertight single body.
