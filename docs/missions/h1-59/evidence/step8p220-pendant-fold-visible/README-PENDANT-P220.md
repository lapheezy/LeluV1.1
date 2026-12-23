# PENDANT P220 — real pass False

## Shape fixes
- Strap width **3.00 mm** = 0.74 of the 4.05 mm ring outer diameter. Printed photo pixels: ring **530 px**, strap **390 px**, ratio **390/530 = 0.736**.
- Fold extended down: lowest point y **32.025 mm**, which is **0.75 mm** below the ring tube outer top (32.775 mm). Fold outer radius kept **1.275 mm**, round end flat **0.0 mm**, corner radius **1.50 mm**, gap to ring tube **0.50 mm** both sides. Hidden top arc **95.6°** hidden, **84.5°** visible (pass >= 90 hidden).
- Apex short rounded point: tip radius **0.45 mm**, top y **30.70 mm**. Width at the ring lower inner edge (y 29.525) **2.466 mm**. Width 0.6 mm below tip (y 30.10) **1.722 mm**. Taper length from 2.4 mm width to tip **1.14 mm**. Join step **0.0001 mm**, join angle change **3.93°**.
- Shoulder-up slices every 0.25 mm (y: width mm): 29.25: 3.142; 29.50: 2.712; 29.75: 2.291; 30.00: 1.932; 30.25: 1.345; 30.50: 0.748; 30.75: 0.000. Drops: 0.430, 0.421, 0.359, 0.587, 0.597, 0.748. Second differences: 0.009, 0.062, -0.228, -0.010, -0.151. Width drops monotonically with no inward step, but one second difference 0.062 mm is above the 0.06 mm convexity tolerance used in the job, so **p220_apex_width_smooth_ok = False**.
- Front chain link kept tube **0.55 mm**, outer face **2.45 mm**.

## Checks (job pass False)
- Watertight True; open edges **0**; non-manifold **0**; bodies **12**; total **12** — PASS
- Fold below ring tube outer top **0.75 mm** (limit 0.60–0.90) — PASS
- Fold outer radius **1.275 mm** (1.20–1.30) — PASS; round end flat **0.0 mm**, corner radius **1.50 mm** — PASS; gap **0.50/0.50 mm** — PASS
- Apex widths **2.466 / 1.722 mm**, taper **1.14 mm** — PASS; join step **0.0001 mm**, angle **3.93°** — PASS
- Apex slice smoothness — **FAIL** (one second difference 0.062 mm vs 0.06 mm tolerance)
- Strap ratio **0.741** vs 0.74 — PASS
- Chain link tube **0.55 mm**, face **2.45 mm** — PASS; chain front crossing **1.40 mm**
- Spike count **0** — PASS
- Ring arc hidden **95.6°** — PASS
- Registration pairs at 40 px/mm: ring outer model **162.0 px** vs photo **178.4 px** (diff **16.4 px**); strap model **120.0 px** vs photo **96.7 px** (diff **23.3 px**); fold-lowest-to-ring-centre model **51.0 px** vs photo **33.6 px** (diff **17.4 px**) — **FAIL** (limit 4 px each). The photo copper threshold picked up dark ring edge and shadow, and the photo strap is narrower than the requested 3.00 mm.
- Edge offsets: strap left/right at y33.5,35,36.5 = 76/106, 56/43, 66/55 px; fold lowest 22.09 px; mean **60.58 px** — **FAIL**.
- Emblem unchanged: bounds **[-4.97, 9.519, 4.97, 23.238] mm**, area **37.004 mm²**, holes **12**, margin **2.148 mm**, symmetry **0.0**, straightness **0.0**, widths **0.4126 mm**, circle radius **4.1159 mm** — PASS.

## Measurements from photo
- Apex point y **30.60 mm** (accepted model 30.75 mm).
- Ring centre y **30.75 mm**, outer diameter model 4.05 mm; photo row extent read **4.46 mm** (includes dark edge); tube **0.80 mm**; plane XY picture plane.
- Photo fold lowest y **31.591 mm**, which is **0.841 mm** above ring centre and **1.184 mm** below the model ring tube outer top.
- Strap photo row extent **2.417 mm**; requested ratio 0.74 -> 3.00 mm.

## Pictures (checked)
- P220-bail-front-4x.png: photo left, model right, same crop x -2.7..2.7 mm, y 27.6..39.0 mm at 40 px/mm, 4x nearest. I looked: ring top is hidden behind the rounded fold, fold bottom sits inside the ring opening, apex dome appears inside the ring opening, chain end link lies in front of the strap. Model strap is wider than the photo strap.
- P220-bail-3q.png: shaded 3/4, bail fills most of the frame, round fold, two layers, ring and chain links visible.
- P220-bail-top.png: shaded from above, bail fills most of the frame, ring and gap between layers visible.
- P220-overlay-silhouette.png: flat white bail+ring silhouette at 50 % over the photo crop. I looked: model strap is wider than the photo strap and the ring sits slightly lower.

## Slowest step
- Front 40 px/mm render **47.6 s**; job elapsed **80.7 s**.
