# P150 — pendant body with straight angular shoulders (guard PASS)

Pendant only. Vest files not touched. Head `cbf1f4b5`. Clock started about 17:34:00Z, stop 17:38:00Z, report 17:40Z (~1.5 min late; two 47 s runs, first had a wrong module y range).

## Guard: PASS
- Total height 40.0, body height 34.0 (33.981), width 22.01 (21.5..22.5), depth 9.5 (<= 9.9), frame 1.6: pass.
- All 55 bodies watertight: pass. Outline JSON saved: pass.

## Outline (from P141 copper trace)
- Source: P141-outline-trace.json (step8p141-pendant-trace), right half, widest point x 11.072 at y 13.74.
- Strip and module touch ranges on the body (from P142 part placement): strip y 18.36..29.08, module y 10.52..19.48.
- Lower body: P141 points kept from the tip up to the widest point (y 13.74).
- Upper body: the P141 module notch and the concave narrowing (strip range and above) are replaced by one straight shoulder line from the widest point (11.072, 13.74) to the neck corner (2.2, 33.0). Neck 4.4 mm wide over y 33.0..34.0, as P144.
- Right half mirrored about the centre line, resampled to 200 points, gaussian smooth sigma 1 px (0.047 points).
- Width 22.01 mm, photo ratio 0.6474. Widest point y 13.74 mm from the tip (40 % up: lower-middle, not the top third).
- P141 rows vs model outline: mean 0.65 mm, max 2.10 mm (the straight shoulder sits outside the concave P141 shoulder at mid height).

## Parts (P149 settings kept)
- Frame 1.6, glass, back plate, emblem scale 0.94 margin 0.612, strip 2.6x11.0 at 24.73 deg overlap 1.20, module 5.0x8.0 at -24.73 deg inset 3.95 overlap 0.36, max outside 2.424 <= 2.5.
- Bail 5.0 wide y 34..40, 2.0 thick, bore 3.8x4.6, ring in front (z gap 0.6), 45-link V chain, hole 80.3 % visible, 0 intersections.

## Pictures (all opened)
P150-front.png, P150-side.png, P150-three-quarter.png, P150-front-vs-reference.png, P150-overlay.png, P150-zoom-bail.png.

## Plain answers
- Shoulders straight and angular like the photo: yes. Front shows a shield shape: straight sides from the widest point up to the 4.4 mm neck, slight corner at the widest point, no dome, no narrow neck.
- Widest point at the top third: no. It is at y 13.74 mm of 34.0 mm, 40 % up from the tip (lower-middle).

## What still does not match
- Overlay: the straight red shoulder line runs outside the photo copper edge at mid height (up to about 2 mm), because the photo frame shoulder curves slightly inward and the model shoulder is straight by request.
- Module overlap with the frame is 0.36 mm (was 2.44 mm in P149); the module sits on the straight shoulder and sticks out 2.424 mm.
- Chain V rise 44.64 mm < 60 (22 links per strand too few), same as P148/P149.
- Glass is one dome with one reflection band; photo has an inner oval edge.

## Slowest step
The 47 s build-and-render run, done twice (55 meshes + 6 pictures).
