# PENDANT P212 — symmetric eight-stroke emblem

Branch mission/vest-pendant-looks; base head 15c0bfed. Pendant emblem only. Bail, vest V148, Neko, Cosmos and the 466/495 clock were not changed.

## What I built
- Built the eight strokes from attached pendant-emblem-p212-geometry.md with the same registration (x=(px-942)*scale, y=(3067-py)*scale, scale=0.019645 mm/px).
- Circle centre (942,2336), centreline radius 209.5 px; bottom corners (704,2572) and (1180,2572); crossbar (747,2457)-(1137,2457); inner slants from (942,2185) to the two bottom corners; widths 21 px = 0.4126 mm.
- Flat emissive material, glow and bloom off, 40 px/mm, P203 crop framing.
- Job pass is **False** only because the edge-ramp check reported **5.773 px** at crop y,x [493,106] (limit 1.5). All geometry, symmetry, width, straightness, junction, circle, watertight, margin and glass checks pass.
- P212-vs-target.png uses a target panel drawn from the attached geometry numbers (target above, render below), because the attached PNG was not present as a workspace file.

## Check numbers
- Mirror symmetry about x=942: **0.0 mm** (limit <=0.02) — PASS
- Straightness, seven straight strokes: all **0.0 mm** (limit <=0.02) — PASS
- Width evenness: all **0.0 mm** (limit <=0.01) — PASS
- Stroke widths: all **0.4126 mm** vs 0.4126 mm (limit 0.01) — PASS
- Junction gaps: all 9 **0.0 mm** (limit <=0.05) — PASS; overshoot **0.0 mm** — PASS
- Circle centre **[0.0, 14.3615] mm**, radius **4.1159 mm**, centre/radius error **0.0 mm**, roundness **0.0 mm** — PASS
- Watertight **True**; open edges **0**; non-manifold **0**; bodies **70** — PASS
- Inside glass **True**; margin **2.148 mm** (limit >=2.0) — PASS
- Bounds **[-4.97, 9.519, 4.97, 23.238] mm**; area **37.004 mm²**
- Glass luminance **24.3** (limit <25) — PASS
- Openings count: **12** (report only)
- Render mask vs photo mask IoU: **0.4299** (report only; straight strokes vs bowed photo)
- Edge sharpness worst 10-90 % ramp: **5.773 px** = 0.1443 mm at crop y,x [493,106] — **FAIL**

## Slowest step
- Front 40 px/mm render, **79.5 s** (job elapsed 117.9 s). Session ran past the 5-minute clock.
