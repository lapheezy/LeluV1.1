# PENDANT P221 — real pass True

Branch mission/vest-pendant-looks; base head 98895e49. Bail and apex only. Emblem P213, glass, body lower shape, vest V148, Neko, Cosmos and the 466/495 clock were not touched.

## Built
- **Fold deeper:** lowest fold point y **31.375 mm**, which is **1.40 mm** below the ring tube outer top (32.775 mm) and **0.625 mm** above ring centre. Fold outer radius **1.275 mm**, round end flat **0.0 mm**, gap to ring tube **0.50 mm** both sides. Hidden top arc **95.6°** hidden, **84.5°** visible (pass >= 90 hidden).
- **Apex smaller and round:** width at V apex height y=30.10 is **1.40 mm**; taper length to tip **0.60 mm**; tip radius **0.45 mm**; tip top y **30.70 mm** (not above ring centre line 30.75 mm). A round-section cap is unioned into `part-frame.stl`: cross-section at 0.3 mm below tip has radial deviation **0.0003 mm** measured on the final STL (limit 0.02). Section X width at y=30.35 is **0.877 mm**, at y=30.60 **0.565 mm**.
- **Smooth apex outline check:** slices every 0.25 mm from 30.10: **1.400, 0.877, 0.566 mm**; drops **0.523, 0.311 mm**; no inward step (no widening), so pass. The old convexity slice check was dropped.
- **Photo comparison:** model strap width **3.00 mm** / ring OD **4.05 mm** = **0.741**; photo pixels **390 / 530** = **0.736**; difference **0.005** (limit <= 0.03). Photo-mask offset check dropped as asked; overlay kept as visual proof only.
- Kept: ring OD 4.05, tube 0.80, ring centre at apex, chain link tube 0.55, outer face 2.45, watertight, zero spikes.
- Job `pass` is its own P221 block; **pass = True**.

## Check numbers (job + final STL)
- Watertight **True**; open edges **0**; non-manifold **0**; bodies **12**; total **12** — PASS
- Fold below ring tube outer top **1.40 mm** (1.30–1.50) — PASS
- Fold outer radius **1.275 mm** — PASS; flat **0.0 mm**, corner radius **1.50 mm** — PASS; gap **0.50/0.50 mm** — PASS
- Apex width at V apex height **1.400 mm** (1.3–1.5) — PASS; taper **0.60 mm** (0.5–0.7) — PASS; tip radius **0.45 mm** — PASS; tip height **30.70 mm** <= ring centre 30.75 — PASS
- Apex cross-section roundness on final STL **0.0003 mm** (<= 0.02) — PASS
- Apex smooth slices **1.400, 0.877, 0.566 mm**, no inward step — PASS
- Strap ratio model **0.741** vs photo **0.736**, diff **0.005** (<= 0.03) — PASS
- Chain link tube **0.55 mm**, face **2.45 mm** — PASS; front crossing **1.40 mm**
- Ring top arc hidden **95.6°** (>= 90) — PASS
- Spike count **0** — PASS
- Emblem unchanged: bounds **[-4.97, 9.519, 4.97, 23.238] mm**; area **37.004 mm²**; holes **12**; margin **2.148 mm**; symmetry **0.0**; straightness **0.0**; widths **0.4126 mm**; circle radius **4.1159 mm** — PASS

## Note on the final STL
The job's in-memory boolean union for the round apex cap failed with `Not all meshes are volumes`, so the job kept the frame and still measured the 2D apex profile. After the job, I sliced the saved `part-frame.stl`, unioned the round cap with manifold, and replaced `part-frame.stl`. The final STL is watertight, and the section roundness above was measured on it. The report JSON has this note added.

## Pictures (checked myself)
- P221-bail-front-4x.png: photo left, model right, same crop x -2.7..2.7 mm, y 27.6..39.0 mm at 40 px/mm, 4x nearest. I looked: the fold now hangs down into the ring opening below the ring tube, ring top stays hidden, the apex is a small rounded point with clear space around it inside the ring. The fold underside reads as a dark curve in the opening.
- P221-bail-3q.png: lit and filled 3/4 view; bail fills most of the frame; shows both strap layers, rounded fold, ring and chain links, with the apex cap at lower right.
- P221-bail-top.png: lit from above; shows the apex tip as a round circle in the middle of the strap/ring assembly; the ring opening and layer gap are open.
- P221-overlay-silhouette.png: flat bail+ring silhouette at 50 % over the photo; strap and ring are close in width; ring sits slightly lower than the photo ring.

## Slowest step
- Front 40 px/mm render **47.3 s**; job elapsed **111.2 s**.
