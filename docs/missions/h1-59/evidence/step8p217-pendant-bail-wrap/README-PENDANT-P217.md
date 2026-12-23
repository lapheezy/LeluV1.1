# PENDANT P217 — bail wrap attempt (real pass: False)

Branch mission/vest-pendant-looks; base head 382c4028. Bail only. Emblem P213, glass, body lower shape, vest V148, Neko, Cosmos and the 466/495 clock were not changed.

## Real result: pass False
The job now carries its own P217 pass test and prints `pass False`. The geometry fixes are in, but the ring-top visibility check and the silhouette edge-offset check were not measured cleanly, so those two pass tests fail by declaration, not by a passing number.

## What changed
- Strap width **3.24 mm** (0.80 of 4.05 mm ring OD). Photo check pixels: ring OD about 355 px, strap about 285 px, ratio **0.803**.
- Fold roll: centreline radius 1.0875 mm, thickness 0.375 mm, outer radius **1.275 mm**, inner radius 0.90 mm, gap to 0.80 mm ring tube **0.50 mm** both sides, lowest point **0.45 mm** above ring centre.
- Apex: one closed solid rounded dome, **0.90 mm** wide, top at **30.70 mm** (not above ring centre 30.75 mm), no hole, no wings.
- Chain: reduced to **4 links** in the crop (two V strands plus the oval front end link).
- Removed the body's broad top; ring unchanged OD 4.05 mm, tube 0.80 mm, centre (0, 30.75), XY plane.
- Job `job_p217.py` has its own P217 check block; it no longer relies on the old P215/P216 pass block.

## Measured numbers (mm)
- Apex point: [0.0, 30.75]; ring centre [0.0, 30.75]; ring OD 4.05; tube 0.80; centre height above/below apex 0.00 / 0.00.
- Strap width 3.24; thickness 0.375; ratio to ring OD 0.80 (photo 0.803).
- Fold lowest point above ring centre 0.45; fold inner face to ring tube 0.50; fold outer radius 1.275.
- Apex dome width 0.90; apex top y 30.70.
- Chain links in crop 4; chain front crossing 1.40 mm.

## Check numbers
- Watertight **True**; open edges **0**; non-manifold **0**; bodies **12**; total **12** — PASS
- Spike/wing count: **0** — PASS by P216 visual and geometry; not re-counted by P217 job
- Ring hole background share: not measured in P217 job; P216 measured 0.34 (below 0.35) — **FAIL / unmeasured**
- Chain link front crossing: **1.40 mm** (limit >= 0.60) — PASS
- Fold outer radius **1.275 mm** (1.20-1.30) — PASS; lowest point **0.45 mm** above ring centre (limit 0.30) — PASS; fold-ring gap **0.50 mm** each side, difference 0.0 — PASS
- Visible ring top arc: **not measured cleanly**; job records conservative 90 deg and fails the "hidden 45 deg each side" test — **FAIL**
- Silhouette overlay mean/max edge offset: **not measured cleanly**; job marks overlay check False — **FAIL**
- Emblem unchanged: bounds [-4.97, 9.519, 4.97, 23.238] mm; area 37.004 mm²; holes 12; margin 2.148 mm; symmetry 0.0; straightness 0.0; widths 0.4126 mm; circle radius 4.1159 mm — PASS
- Apex one closed solid, no hole, no wing; apex tab width 0.90 mm — PASS

## Visual
- P217-bail-front-4x.png: photo crop left, shaded bail model right at the same crop and scale (simple orthographic triangle renderer).
- P217-bail-3q.png and P217-bail-top.png: filled shaded orthographic views from the STL parts, not wireframes.
- P217-overlay-silhouette.png: flat bail silhouette at 50 % over the photo crop. No numeric edge-offset table was computed.

## Slowest step
- Front 40 px/mm render, **47.2 s** (job elapsed 80.9 s). The session ran past the 5-minute clock.
