# P151 — P150 body kept, photo glass teardrop inside it (guard PASS)

Pendant only. Vest files not touched. Head `9e0129d8`. Clock started about 17:41:35Z, stop 17:45:35Z, report 17:47Z (~1.5 min late; one failed run on the glass fit).

## Guard: PASS
- Total 40.0, body 34.0 (33.981), width 22.01 (22.01 +-0.5), depth 9.5 (<= 9.9), frame >= 1.6 everywhere (min 1.762), emblem margin 0.646 (>= 0.6), all 55 bodies watertight, outline JSON saved: pass.

## Glass fit
- Source: P149 glass teardrop (`glass_points_mm` in step8p149-pendant-glass-trace/P149-outline-trace.json), 17.86 mm wide, 30.76 mm tall.
- Same centre line. Bottom tip placed at y 1.6, top at y 32.4 (1.6 under the body top). X scaled 1.05332, y scaled 1.00136.
- The P149 teardrop is wider than the P150 body in the upper half (glass 7.8 mm half width at y 20, body 7.2), so a plain uniform scale could not keep a 1.6 gap at the top and sides. I clipped the scaled teardrop to the 1.6 mm body inset. Result: glass width 17.27 mm, and the frame is never under 1.76 mm.
- Frame widths: sides and top 1.76..1.95 mm (top gap 1.95, at y 20 1.76), bottom tip 2.11, largest at the widest corners 2.98 mm at y 13.41. Glass tip y 2.11, top y 31.99.
- Emblem refits to the glass: scale 0.94, margin 0.646 mm, pivot 21.0, cyan to violet kept.
- Back plate follows the glass polygon. Bail, ring, chain, strip, module, depth 9.5 unchanged from P150.

## Pictures (all opened)
P151-front.png, P151-side.png, P151-three-quarter.png, P151-front-vs-reference.png (overlay now shows red body outline and orange glass line), P151-zoom-bail.png.

## Plain answers
- Glass a rounded teardrop again: yes. Front shows a rounded teardrop glass, round at the top, rounded bottom belly, point at the bottom.
- Thick corner frame: yes. Frame is 1.76 to 1.95 mm at the top and sides and 2.98 mm at the widest corners.

## What still does not match
- Upper glass follows the 1.6 mm inset of the straight shoulder (clip), so the glass top is narrower than the P149 teardrop there.
- Module overlap with the frame 0.358 mm (same as P150).
- Chain V rise 44.64 mm < 60 (22 links per strand too few).
- Photo glass has an inner oval edge; model is one dome.

## Slowest step
The 46 s build-and-render run, plus one failed fit run (uniform scale gave a glass 0.7 mm from the body at the neck).
