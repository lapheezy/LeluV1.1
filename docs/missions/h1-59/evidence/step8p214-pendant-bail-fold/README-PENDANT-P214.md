# PENDANT P214 — folded bail over ring

Branch mission/vest-pendant-looks; base head d95354a9. Pendant bail only. Emblem P213 geometry and numbers unchanged. Bail, vest V148, Neko, Cosmos and the 466/495 clock were not changed.

## What I built
- Added a real round through-hole in the copper tip (diameter 0.84 mm, centre 0.45 mm below the tip point).
- Ring: one torus, 128 segments around, 48 around the tube, in the XY picture plane, passing through the tip hole.
- Strap: one folded band with constant thickness 0.62 mm, width 2.32 mm, rounded U fold wrapping the ring top at a constant 0.35 mm gap on both sides; two layers run up to y 39.2 mm.
- Chain end link moved to pass sideways through the strap opening at the top.
- Flat emissive emblem unchanged; 40 px/mm front render.

## Measured numbers
- Ring outer diameter **4.40 mm**; tube diameter **0.80 mm**; centre **1.35 mm** above tip point; plane **XY picture plane**.
- Strap width **2.32 mm**; thickness **0.62 mm**; fold height above ring **0.97 mm**; gap to ring left **0.35 mm**, right **0.35 mm**.
- Tip hole diameter **0.84 mm**; centre **0.45 mm** below tip point.

Render, job, STL files and images commit: 2cf867e5 (the README was accidentally included in that commit too; this report commit records the final file).

## Check numbers (job pass: True)
- All bodies watertight **True**; open edges **0**; non-manifold **0**; bodies **70** — PASS
- Strap thickness deviation **0.0 mm** (limit <=0.02) — PASS
- Strap-ring gap both sides **0.35 mm** (>=0.30, diff 0.0 <=0.10) — PASS
- Ring passes through tip hole: intersection **False**; hole clearance **0.02 mm** (<=0.20) — PASS
- Through-hole clear width **0.70 mm** — PASS
- Ring roundness deviation **0.0 mm** (limit <=0.02) — PASS
- Emblem unchanged: bounds [-4.97, 9.519, 4.97, 23.238] mm; area 37.004 mm2; holes 12; margin 2.148 mm; glass luminance 24.3; symmetry 0.0; straightness 0.0; widths 0.4126; circle radius 4.1159 mm — PASS
- Body count **70**.

## Visual
- P214-bail-front-4x.png: photo left, render right; rounded fold now visible at the bottom of the strap over the ring.
- P214-bail-3q.png: three-quarter view of strap layers, ring, tip and chain link.
- P214-bail-top.png: top view showing the strap opening with the ring between the two layers.

## Slowest step
- Front 40 px/mm render, **149.1 s** (job elapsed 183.7 s). Session ran past the 5-minute clock because the bail fold geometry was corrected twice after visual review.
