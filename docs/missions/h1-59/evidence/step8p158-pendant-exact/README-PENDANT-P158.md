# P158 — exact outline, raw photo contour (guard FAIL: no commit)

Pendant only. Vest files untouched. Head `d09a24cb`. Clock started 18:33:30Z, stop 18:37:30Z, report 18:46Z (about 9 min late; 5 debugging runs).

## Guard: FAIL (no commit)
- Total 40.0 (39.99): pass. Depth 9.5: pass. Emblem margin 0.650: pass. 55 bodies watertight: pass.
- Frame smallest gap 0.857 (0.4..1.2): pass. Frame LARGEST gap 2.741 (limit 2.6): FAIL.
- Body-to-photo distance: mean 0.088 (limit 0.10): pass. LARGEST 0.577 (limit 0.30): FAIL.
- Because two guard items fail, nothing is committed. job_p158.py and this evidence folder are untracked.

## What was built
- Body: raw clean photo copper contour, no Douglas-Peucker, no landmarks, only gaussian 0.5 px smoothing on the averaged left/right photo rows; strip y 9.9..20.7 and module y 9.9..14.4 rows replaced by straight lines between the clean rows above and below; 2000 points; same scale 0.019646 mm/px and origin (x 935.0 px, y_tip 3067.0 px).
- Top: the photo copper shoulders merge into the ring. The body ends where the copper ends at the ring; top y = 31.297 mm. The top closure follows the photo copper top boundary across the waist (ring bottom). This makes small horns at the top (y 30.2..31.3), and the bail base (31.297) floats just above the lower top dip of the body in the render.
- Body width 20.367 mm (guard 19.72 +-0.6 = 19.12..20.32 -> WIDTH FAILS TOO by 0.047 mm), widest y 9.88.
- Glass: raw photo glass contour, same scale and origin, no fit, no clip: width 15.953, y 1.866..28.939, inside body.
- Frame gaps: min 0.857, max 2.741; top 1.748, tip 1.866, side 1.187 at y 12.77, corner max 1.682 at y 10.63. The largest gap 2.741 is at the body side corners (widest corner of body to glass corner).
- Body-to-photo check: nearest raw photo copper edge pixel for each of 2000 body points: mean 0.088 mm, max 0.577 mm. Worst points: (-9.54, 10.84) 0.577, (-9.55, 10.80) 0.566, (-10.09, 9.75) 0.526, (-1.65, 29.96) 0.519. The first three are on the repaired strip line (the photo has raised tab/text there); the last is the shoulder-to-closure joint. On the clean photo edge the body points sit on the copper edge pixels (mean 0.088).
- Bail: capsule extended down to the body top (base y 31.297, top y 40.0); ring, chain keep P157 positions; strip and module moved to photo heights: strip y 9.9..20.7 centre 15.30, module y 9.9..14.4 centre 12.15; overall width 22.0.
- Emblem refits to glass at 0.66+ margin: scale 1.04, margin 0.650, cyan to violet kept.
- JSON: P158-outline-trace.json, job-p158-report.json.

## Pictures (opened)
P158-front.png, P158-side.png, P158-three-quarter.png, P158-front-vs-reference.png, P158-overlay.png, P158-overlay-top-third.png, P158-overlay-bottom-third.png, P158-zoom-bail.png.

## Plain answer
- Orange glass line: on the photo glass edge all round.
- Red body line: on the photo copper edge along both sides, side corners and bottom tip (raw contour, no simplification). At the top it follows the ring merge with small horns; it does not smooth into the ring, and the bail floats above the centre dip.

## What still does not match
- Largest body-to-photo distance 0.577 mm (>0.30) at the strip repair line and shoulder joint.
- Largest frame gap 2.741 mm (>2.6) at the side corners; body width 20.367 (0.047 over the 20.32 guard limit).
- Top horns and floating bail base; tabs lower than photo; chain V rise 44.64 < 60; strip lettering rough.

## Slowest step
Five job runs of 45-50 s plus debugging: top closure direction (min vs max row), glass gap/top definition, and tab row ranges. Report about 9 min late.
