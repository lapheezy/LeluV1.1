# PENDANT P211 — emblem from eight exact strokes

Branch mission/vest-pendant-looks; base head 89aa69b4. Pendant emblem only. Bail, vest V148, Neko, Cosmos and the 466/495 clock were not changed.

## What I built
- Built the eight strokes from attached pendant-emblem-p211-geometry.md in photo pixels, converted with the existing photo registration (x=(px-942)*scale, y=(3067-py)*scale, scale=0.019645 mm/px).
- All widths 21 px = 0.4126 mm. Outer triangle mitered at apex, inner pair mitered at the inner point, other ends flat; circle true ring centre (945,2325), radius 238 px.
- Flat emissive material, glow and bloom off, 40 px/mm, P203 crop framing.
- Job pass is **False**: openings 15 not 7, mirror symmetry 0.11788 mm over 0.05, and photo IoU report 0.2888. Widths, straightness, junctions, circle and watertight checks pass.
- P211-vs-target.png was generated from the attached geometry numbers (target above, render below), because the attached PNG was not present as a workspace file.

## Check numbers
- Straightness (limit <=0.02 mm): all seven straight strokes **0.0 mm** — PASS
- Width evenness (limit <=0.01 mm): all strokes **0.0 mm** — PASS
- Stroke widths: all **0.4126 mm** vs 0.4125 mm (limit 0.01) — PASS
- Junction gaps: all 9 **0.0 mm** (limit 0.10) — PASS; overshoot **0.0 mm** — PASS
- Circle centre **[0.0589, 14.5776] mm**, radius **4.6758 mm**, centre/radius error **0.0 mm**, roundness error **0.0 mm** — PASS
- Openings: **15** vs target **7** — FAIL
- Render mask vs photo mask IoU: **0.2888** (report only, pass test not IoU; photo strokes bow up to 0.8 mm) — report
- Edge sharpness worst 10-90 % ramp: **1.164 px** = 0.0291 mm at 40 px/mm; worst at crop y,x [305,264] — PASS
- Mirror symmetry max deviation: **0.11788 mm** (limit <=0.05) — FAIL
- Watertight **True**; open edges **0**; non-manifold **0**; bodies **70** — PASS
- Inside glass **True**; margin **2.131 mm** (limit >=2.0) — PASS
- Bounds **[-4.95, 9.519, 4.99, 23.238] mm**; area **38.482 mm²**
- Glass luminance **24.3** (limit <25) — PASS

## Slowest step
- Front 40 px/mm render, **79.1 s** (job elapsed 117.2 s). Session ran past the 5-minute clock because the job crashed after render on a missing variable, then was rerun.
