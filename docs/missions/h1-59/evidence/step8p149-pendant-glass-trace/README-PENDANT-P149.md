# P149 — pendant body retraced from the black glass (guard PASS)

Pendant only. Vest files not touched. Head `edd798ba`. Clock started about 17:27:55Z, stop 17:31:55Z, report 17:33Z (~1 min late; two 49 s runs, first failed on screw slot and a glass shift bug).

## Guard: PASS
- Total height 40.0, body height 34.0 (33.995), depth 9.5 (<= 9.9), frame 1.6: pass.
- All 55 bodies watertight (0 open edges, 0 non-manifold edges, 1 shell each): pass.
- Outline JSON saved: P149-outline-trace.json, beside old P141-outline-trace.json in its old folder (not deleted): pass.
- No body outline point more than 0.5 mm outside glass + 1.6 mm: max 0.053 mm: pass.

## Outline
- Black glass only: V < 80 in the pendant area of `lelu-pendant-front.png`, close + open, largest dark blob, external contour filled (holes filled), right half mirrored about the centre line, gaussian sigma 6 px.
- Glass bbox px: y 1594..2972 (h 1378), x centre 941.5, max width 799 px. Offset +1.6 mm frame, scale 0.022352 mm/px, body 34.0 mm tall, 200 points.
- Body width 21.06 mm, photo ratio 0.6194, widest point y 13.86 mm from the tip (about 41 % up from the tip).
- Raw glass contour vs model glass line: mean 1.09 mm, max 1.88 mm (the line the eye fits is the smoothed one; raw rows carry mask noise).
- Overlay: red model outline on the photo. It sits on the outer frame edge all round, with no bump at the strip or module. It runs just inside the outer copper silhouette where the photo frame widens to carry the EEG strip and the module, because the body outline no longer includes those parts.

## Parts rebuilt on the new outline (P148 settings)
- Frame 1.6, groove 0.6, black glass inset (crown), back plate 1.1, emblem cyan to violet raised 0.25, margin 0.724 mm, scale 0.84.
- EEG strip 2.6 x 11.0 at angle 44.87 deg, overlap 1.235 mm, x -9.63..-0.52. Module 5.0 x 8.0 at angle 15.73 deg, overlap 2.441, x 6.13..12.83, max outside 2.425 mm <= 2.5.
- Bail 5.0 wide, y 34..40, 2.0 thick, bore 3.8 x 4.6, 1.0 mm ring wire in front (z gap 0.6, clearance 0.4), 45 chain links (22 + 22) in a V through the bore, hole 80.3 % visible, 0 chain intersections.
- Change made: screw slot depth 0.29 mm instead of 0.30 (floor at z +0.01). At 0.30 the cut reached the screw base and left 1 non-manifold edge on each screw; the old angle hid it.

## Pictures (all opened)
P149-front.png, P149-side.png, P149-three-quarter.png, P149-front-vs-reference.png, P149-overlay.png, P149-zoom-bail.png.

## Plain answers
- Smooth now, no bumps at the strip and module: yes. The front shows one smooth teardrop, rounded at top, pointed at bottom.
- Widest point: y 13.86 mm above the tip, at the middle-lower belly. Width 21.06 mm.

## What still does not match
- Model is 1.1 mm narrower than the old copper trace (21.06 vs 22.14) and 1.4 mm narrower than the photo frame where the strip and module sit; the photo frame swells around those parts, my frame does not.
- Chain V rise 44.64 mm < 60 (same as P148: 22 links per strand is too few). Chain link 1 to ring and link-link gaps: last link gap 38.8 mm because the V length differs; not touched here.
- Photo has the centre glass reflection ring (inner glass oval edge); model glass is one dome with one reflection band.
- Render side view shows voxel steps on the frame side wall (heightfield grid 0.18).

## Slowest step
Script preparation and two 49 s runs (49 s each: 55 meshes + 6 pictures at 20 px/mm). One failed run: screw slot non-manifold and glass shift bug.
