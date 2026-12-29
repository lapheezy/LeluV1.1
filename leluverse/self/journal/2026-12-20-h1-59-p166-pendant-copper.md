---
date: 2026-12-20
title: P166 pendant dark warm copper, patina, heavier chain, deeper glass
by: Buffy (Codebuff)
commits: [1b4e345c]
playbooks:
  - h1-59-fast-cad-loop
---
# P166 — copper colour #8B5A3C, recess #5C3626, patina #6B4A32, chain wire 0.7

Pendant only; vest files untouched. Geometry unchanged except chain link wire and outer size as asked.

## What was done
- Copper: base #8B5A3C, roughness 0.42, metallic 1.0; recess copper #5C3626 next to glass, under bail foot, behind strip and module, in EEG SENSOR letters; patina #6B4A32 blended on lower third of frame; bright bevel rim from the soft key.
- Glass: base #05070B, dome highlight #16202C, roughness 0.15; emblem unchanged.
- Chain: same copper finish; wire 0.7 mm (up from 0.6), outer 3.4 x 2.6 mm, 63 links, same V and pitch 2.0, rise 62.48 mm.
- Guard pass: 40.0, mean 0.097 max 0.593, chain wire 0.7, 73 bodies watertight. Commit and push.

## What went wrong
- Nothing broke; one 138 s run because recess tone computes per-vertex distances to glass, strip, module and bail outlines.

## What still does not match
- Photo copper is a bit more mottled and warmer in lit areas; patina here is a smooth gradient.
- Tabs lower than photo; strip lettering rough; fine frame wall bands in side view.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p166.py`.
