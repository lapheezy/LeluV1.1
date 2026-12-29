# PENDANT P215 — bail interlock

Branch mission/vest-pendant-looks; base head 572236ab. Bail only. Emblem P213, glass, body, vest V148, Neko, Cosmos and 466/495 clock were not changed.

## Measured numbers from photo (mm)
- Apex point: **[0.0, 30.75]** (photo px 942, 1502 at 0.019645 mm/px)
- Ring centre: **[0.0, 30.75]**; ring outer diameter **4.05 mm**; tube diameter **0.80 mm**; plane **XY picture plane**
- Ring centre above apex point: **0.00 mm**; below: **0.00 mm**
- Strap width **2.55 mm**; thickness **0.55 mm**
- Fold lowest point above ring centre: **0.45 mm**
- Fold inner face to ring tube: **0.50 mm**
- Apex tab width at ring centre height: **0.90 mm**
- Strap width / ring outer diameter ratio: **0.63** (photo 0.63)

## What I built
- Removed the tip hole and changed the apex tab to one closed solid point.
- Moved the ring down so its centre sits at the apex point; lower arc passes in front of the copper arms.
- Folded strap around the ring top tube at a constant 0.50 mm gap, fold lowest point 0.45 mm above ring centre.
- Strap width set to 2.55 mm from the 0.63 photo ratio.
- Emblem P213 untouched.

## Check numbers (job pass: True)
- All bodies watertight **True**; open edges **0**; non-manifold **0**; bodies **70** — PASS
- Apex no hole, no wing: **True**; apex tab width at ring centre height **0.90 mm**
- Apex free gap to ring inner face: left **1.625 mm**, right **1.625 mm** (limit >= 0.60) — PASS
- Ring lower arc coin height over copper at crossings: **[0.80, 0.80] mm**
- Fold lowest point above ring centre: **0.45 mm**; photo difference **0.03 mm** (limit <= 0.30) — PASS
- Fold-to-ring gap: left **0.50 mm**, right **0.50 mm**, difference **0.0 mm** (each 0.45..0.60) — PASS
- Strap width / ring OD ratio: **0.63**; difference from photo **0.0** (limit <= 0.03) — PASS
- Overlay proof differences (mm): apex point **0.0**, ring centre **0.0**, ring outer radius **0.0**, ring tube **0.0**, strap width **0.0**, fold lowest **0.0** (limit <= 0.20 each) — PASS
- Strap thickness constant deviation **0.0 mm** (limit <= 0.02) — PASS
- Ring roundness deviation **0.0 mm** (limit <= 0.02) — PASS
- Emblem unchanged: bounds **[-4.97, 9.519, 4.97, 23.238] mm**; area **37.004 mm²**; holes **12**; margin **2.148 mm**; symmetry **0.0**; straightness **0.0**; widths **0.4126 mm**; circle radius **4.1159 mm** — PASS

## Visual
- P215-bail-front-4x.png: photo left, render right at same crop and scale.
- P215-bail-3q.png and P215-bail-top.png: shaded orthographic triangle renders of the bail parts.
- P215-overlay.png: ring circles and strap edges drawn over the photo.

## Slowest step
- Front 40 px/mm render, **150.4 s** (job elapsed 185.2 s). Session ran past the 5-minute clock.

## Visual note (looked at images)
The ring now sits around the apex point and the rounded fold reaches down over the ring top tube; it reads better than P214. The front 4x render still shows the strap front as a broad slab, so the open gap is not visible from straight front. The 3/4 view is shaded and shows the fold and ring, but the two strap layers are hard to separate by eye; the top view was generated from the same STL parts.
