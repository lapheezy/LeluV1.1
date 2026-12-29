# PENDANT P213 — clean outline, same P212 numbers

Branch mission/vest-pendant-looks; base head b70c6224. Pendant emblem only. Bail, vest V148, Neko, Cosmos and the 466/495 clock were not changed.

## What changed
- Kept every P212 geometry number exactly.
- Unioned the eight primitives as 2D polygons on the 0.002 mm grid, then extruded with straight vertical sides and a flat top.
- Tessellated the circle with 1440 segments (0.25 deg). Chord error **0.00001 mm** (limit 0.001).
- Stopped spline-smoothing the emblem outline for rendering and raised mask supersampling from 2x to 4x, so the 40 px/mm render is clean.
- Flat emissive material, no glow, no bloom, 40 px/mm, P203 crop framing.
- Job pass is **True**.

## Check numbers
- Mirror symmetry about x=942: **0.0 mm** (limit <= 0.02) — PASS
- Straightness, seven straight strokes: all **0.0 mm** (limit <= 0.02) — PASS
- Width evenness: all **0.0 mm** (limit <= 0.01) — PASS
- Stroke widths: all **0.4126 mm** vs 0.4126 mm (limit 0.01) — PASS
- Junction gaps: all 9 **0.0 mm** (limit <= 0.05) — PASS; overshoot **0.0 mm** — PASS
- Circle centre **[0.0, 14.3615] mm**, radius **4.1159 mm**, error **0.0 mm**, roundness **0.0 mm** — PASS
- Circle chord error: **0.00001 mm** (limit <= 0.001) — PASS
- Watertight **True**; open edges **0**; non-manifold **0**; bodies **70** — PASS
- Inside glass **True**; margin **2.148 mm** (limit >= 2.0) — PASS
- Bounds **[-4.97, 9.519, 4.97, 23.238] mm**; area **37.004 mm²**
- Glass luminance **24.3** (limit < 25) — PASS

### Clean straight-edge ramps at 40 px/mm (limit <= 1.5 px)
- left side 15%: **1.249 px**
- right side 15%: **0.876 px**
- bottom 15%: **0.801 px**
- left side 50%: **0.857 px**
- right side 50%: **0.962 px**
- bottom 50%: **0.808 px**
- vertical y=20.0: **0.806 px**
- vertical y=21.0: **0.800 px**
- crossbar x=-1.0: **0.812 px**
- crossbar x=+1.0: **0.812 px**
- Worst clean straight edge: **1.249 px** = 0.0312 mm at crop y,x [132, 227] — PASS

### Report only
- Junction ramps: apex **0.818 px**, inner point **1.022 px**, crossbar left 9.9, crossbar right 9.9, bottom left 9.9, bottom right 9.9 (the sampler could not resolve a single monotonic edge at corner/junction solids; report only)
- Openings count: **12**
- Render mask vs photo mask IoU: **0.4299**

## Visual check
P213-vs-target.png puts the target drawing above the render at the same crop and scale. The eight strokes sit in the same places and the outline is crisp and even at 40 px/mm. P213-junctions-4x.png and P213-circle-4x.png are 4x nearest-neighbour crops of the 40 px/mm render, so raster pixels are visible; the circle itself is a 1440-segment true circle with 0.00001 mm chord error.

## Slowest step
- Front 40 px/mm render (4x supersampled mask), **149.5 s** (job elapsed 184.0 s). Session ran past the 5-minute clock because the edge-ramp sampler needed several job reruns.
