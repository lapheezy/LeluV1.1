# H1.59 Phase 8D4 — full vest assembly and gate

## Panel rims
All 14 panel rims pass in panel `(u, z)` space. Independent checker from the
committed STL: max step **0.0258 mm**, **0 reversals**, max residual
**0.01998 mm**, worst mean residual **0.00724 mm**. Opening 8 is shrunk to
20.56 x 13.47 mm; openings 4, 12 and 13 are also shrunk.

## Full vest
Committed full solid `c73427df`:
- watertight true
- 1 component
- 0 boundary edges
- 0 nonmanifold edges
- 0 zero-area triangles
- 624,268 triangles
- bbox 433.54 x 203.02 x 572.92 mm
- volume 865,720.2 mm3

Defects found by the independent checker:
- The back panel and full body show large flat triangles and torn-looking
  opening edges in the pictures.
- Back-opening beads and back shoulder beads are missing. The clean solid has
  24 beads: outline, 18 front bays, 5 front shoulder beads.

## Gate
- PASS, exit 0, health-only on the finished solid.
- REFUSE, exit 2, on `vest-hardware-full.stl`: component_count 6.
- Teeth branch on the finished silhouette: FAIL, max deviation 322.1844 mm,
  84 reversals.

The health gate passes. The visual result and the teeth branch do not.
