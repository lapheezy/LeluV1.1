---
date: 2026-12-21
title: P199 pendant right lug, folded strap bail with large ring, traced triangle-circle emblem on black glass
by: Buffy (Codebuff)
commits: [pending]
playbooks:
  - h1-59-fast-cad-loop
---
# P199 — right lug, top bail/ring, middle emblem

Started from P198 (a1a8be46). Pendant only. Vest V148, Neko and Cosmos untouched.

## What was done
- Right side: removed both slotted screw bodies. Built one small raised rounded copper lug 2.4 mm wide x 4.6 mm long, outer x 11.05 mm, two recessed pin holes 0.38 mm diameter with thin bright copper rims, spacing 1.20 mm.
- Top: bail is one folded copper strap (extruded loop profile, slot open at bottom, rounded top, width 3.1 mm, depth 2.3 mm, wall 0.70 mm), top y 38.80 mm. Large ring OD 4.4 mm, wire 0.80 mm, centre y 32.55 mm; ring top passes through the bail fold. Chain is two strands of 31 links (62 links), wire 0.70 mm, end links in the YZ plane through the bail fold.
- Middle: glass forced near-black glossy with inner lens rim 1.25 mm inside the glass edge. Emblem rebuilt from the photo outline: triangle apex (0,22.70), base y 10.50 half-width 4.50, vertical line, circle centre (0,14.10) radius 4.40, line 0.45 mm, cyan top to violet bottom with soft glow. No bulging curved triangle sides.

## Gotchas
- `LineString(...).buffer()` produces a band with an interior ring. Drawing only its exterior with PIL filled the whole glass brown (old P198 bug) and the whole lens with rim colour. Fill exterior 255 then interiors 0.
- `hmesh` with a polygon that has holes was not watertight (2 non-manifold edges). `trimesh.creation.extrude_polygon` gives a watertight emblem mesh; one zero-area sliver face remains, with 0 open edges and 0 non-manifold edges.
- Suit the emblem circle to the photo row data: top of circle about y 18.4 mm and bottom about y 9.47 mm gives centre y 14.1 and radius 4.4 mm; a larger circle makes the triangle look like a balloon.

## Result
- Job P199: 70 bodies, all watertight, 0 open edges, 0 non-manifold edges, 1 zero-area sliver face in the emblem.
- Clock: 121.9 s total; slowest step front 1x render 62.0 s.
- Evidence: docs/missions/h1-59/evidence/step8p199-pendant-lug-bail-emblem/README-PENDANT-P199.md.
