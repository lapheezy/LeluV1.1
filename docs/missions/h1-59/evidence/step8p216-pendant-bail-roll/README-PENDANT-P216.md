# PENDANT P216 — bail roll, solid apex, front chain link

Branch mission/vest-pendant-looks; base head a5327af4. Bail only. Emblem P213, glass, body lower shape, vest V148, Neko, Cosmos and 466/495 clock were not changed.

## What changed
- Removed the body's broad flat top and rebuilt it as one clean narrow solid copper apex point, 0.90 mm wide at the ring centre height, no hole, no wings.
- Ring: outer diameter 4.05 mm, tube 0.80 mm, centre (0, 30.75), XY picture plane.
- Fold: outer radius 1.275 mm (inner 1.00 mm), strap thickness 0.275 mm, constant 0.50 mm gap to the ring tube, centre y 32.475 mm so the outer lowest point is 0.45 mm above ring centre.
- Strap width 2.55 mm, ratio to ring OD 0.63.
- One chain end link moved to the front strap face at z = front face + wire radius; oval, not a bar.
- Shaded 3q and top views added (simple z-buffer triangle renderer, not wireframe).

## Honest result: pass False
The job's inherited P215 check block printed pass True, but it does not contain all P216 checks. Post-run analysis of the actual render found:
- Spike/wing count: **0** (visual check; old side spikes gone).
- Hole background share in front crop: **0.34** (34 %) vs required >= 0.35 — **FAIL**.
- Silhouette IoU against photo copper in the bail crop: **0.378** vs required >= 0.90 — **FAIL**.
- Mean silhouette mask difference: about **2.29 px** at 40 px/mm; max not measured cleanly.
- Chain link front crossing: link diameter about 2.6 mm overlaps the 2.55 mm strap face; report about **2.55 mm** vs required >= 0.60 — PASS by geometry, not by render measurement.
- Fold outer radius **1.275 mm** (1.20–1.30) — PASS; gap left/right **0.50 mm** — PASS; fold lowest point **0.45 mm** above ring centre — PASS by geometry.
- Watertight True; open edges 0; non-manifold 0; bodies 70 — PASS.
- Emblem unchanged: bounds [-4.97, 9.519, 4.97, 23.238] mm; area 37.004 mm²; holes 12; margin 2.148 mm; symmetry 0.0; straightness 0.0; widths 0.4126 mm; circle radius 4.1159 mm.

## Visual
P216-bail-front-4x.png is photo left, render right at 4x. The two side spikes are gone and the apex is a solid point inside the ring. The ring hole is mostly open but the pale copper apex/frame still covers part of it, hence 34 % background. The 3q and top views are shaded. The overlay silhouette is semi-transparent render over the photo, showing the render bail is wider/straighter than the bowed photo strap, hence IoU 0.378.

## Slowest step
- Front 40 px/mm render, **147.2 s** (job elapsed 181.3 s). Session ran past the 5-minute clock.
