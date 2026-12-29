# P157 — one photo scale for body and glass (guard PASS)

Pendant only. Vest files untouched. Head `2fa2de3d`. Clock started 18:29:20Z, stop 18:33:20Z, report 18:34:30Z (about 1 min late; 2 runs: one NameError, then 46 s run).

## Guard: PASS
- Total 40.0, body 34.0 (33.992): pass. Body width 19.38 (19.72 +-0.6): pass. Overall width 22.0 (22.0 +-0.6): pass.
- Glass width 15.953 (>= 15.0): pass. Emblem margin 0.650 (>= 0.6): pass. Depth 9.5 (<= 9.9): pass. 55 bodies watertight: pass. JSON saved: pass.

## One scale from the photo
- Copper body from bail base (y_px 1336.4) to tip (y_px 3067.0) = 34.0 mm. Scale = 34.0 / (3067.0 - 1336.4) = 0.019646 mm per pixel. Origin: centre x_px 935.0, y_tip_px 3067.0.
- Same scale and origin applied to BOTH contours in photo pixels:
  - Body: P152 clean copper contour (strip and module repaired, left and right averaged), Douglas-Peucker 1.0 mm (9 vertices, same as P156), corners rounded: side 2.5, tip 1.2, shoulder bends 0.8, neck corners 0.35; neck 4.4 wide y 32.5..34. Height 33.99, width 19.38, widest y 10.63.
  - Glass: P149 black glass contour in photo pixels (V<80, close/open, largest blob, filled, right half mirrored about the same centre, gaussian sigma 6 px), mapped with the same scale and origin. NO fitting, NO clipping, NO resizing. Glass width 15.953 mm, tip y 1.866, top y 28.939. Inside the body: yes.

## Frame gaps (just the gap between the two drawn contours)
- Top: 5.061 mm (glass top 28.94 to body top 34.0).
- Tip: 1.866 mm.
- Sides: 1.209 mm at the glass widest row (y 12.77).
- Widest corners: 1.943 mm at y 10.63; in the corner band y 7..15 the range is 0.78..1.98.
- Smallest gap anywhere 0.664 mm at y 16.67 on the upper side (where the straight DP body edge cuts slightly inside the photo copper). Largest 2.287 mm near y 24.5.

## Emblem and parts
- Emblem refit to the glass at 0.6 margin: scale 1.04, margin 0.650 mm, cyan to violet kept, y 8.23..23.37.
- Strip, module, bail, ring, chain, depth as P156: depth 9.5, overall width 22.0. 55 bodies watertight.
- JSON: P157-outline-trace.json (single scale, origin, body outline, glass points, gaps) and job-p157-report.json.

## Pictures (all opened)
P157-front.png, P157-side.png, P157-three-quarter.png, P157-front-vs-reference.png, P157-overlay.png, P157-zoom-bail.png.

## Plain answer
- Red body line: on the photo copper along the sides, side corners and bottom tip; at the top the red neck (4.4 mm wide, y 32.5..34) stands outside the photo copper, because the photo copper closes to the ring there.
- Orange glass line: yes, it now sits on the photo glass edge all round: top, sides and bottom tip (one scale, no fit).

## What still does not match
- Top of body: the neck column does not follow the photo copper; the top frame gap is 5.06 mm (the body goes up to the neck at 34.0, the photo glass stops at 28.94).
- Smallest frame gap 0.664 mm at the upper side (y 16.67): the straight DP edge sits inside the photo copper there, so the body edge is thinner than the photo copper at that spot.
- Tabs sit lower than in the photo; chain V rise 44.64 mm < 60; strip lettering edges rough as before.

## Slowest step
The 46 s job run; one quick fix before it (the half-width helper function was lost when the glass block was replaced).
