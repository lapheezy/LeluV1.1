# P133 — slim pendant 20 mm wide, smoothed shoulder (guard PASS)

Clock start 2026-12-20T15:57:48Z. Branch `mission/vest-pendant-looks` from `f936e968`. Pendant only. No vest files, Neko, Cosmos branch or old evidence touched.

## Guard: PASS
- Total height 40.0 mm (body y 0.0..34.0, bail y 32.5..40.0), body 34.0 mm, widest 20.0 mm (limit 20.0 +-0.2), depth 9.5 mm (limit 9.9), frame 1.6 mm.
- Six bodies, each 0 open / 0 non-manifold / 0 zero-area faces and 1 shell:
  - part-frame y 0.0..34.0 x +-10.0; part-black-inset y 3.60..31.78 x +-7.8; part-back-plate y 0.0..34.0; part-bail y 32.5..40.0 x +-3.5; part-jumper-ring y 32.2..37.6 z 1.9..3.3; part-emblem y 13.09..20.38 x +-3.61.
- Four pictures rendered and opened.

## What was built
- Outline: P132 three-Bezier right half (0,0)-(11.9,20.5)-(11.0,29.2)-(3.5,34.0), r 1.0 rounded tip; shoulder near y 29 smoothed by blending the x curve with a gaussian (sigma 24 samples, about 1.2 mm) for y above 26; mirrored; x scaled by 0.8152 to widest 20.0 mm; y normalized to body 0.0..34.0.
- Neck at y 34 measures 6.17 mm (brief said 5.8 mm; x scale 0.8152 on the smoothed outline gives 6.17). Not in the guard.
- Frame, glass, back plate, bail and ring follow the slim outline; bail stays 7.0 mm wide (now wider than the 6.17 mm neck, so it overhangs slightly); ring keeps centre (0, 34.9, 2.6) in front of the bail.
- Emblem: auto-fit started at full 1.0 scale. The largest scale that keeps 1.5 mm clear black margin in the slim glass is 0.46 (margin 1.51 mm). Lines are then 0.32 mm wide, not 0.7 mm; triangle base corners are at +-3.45 mm, not +-7.5 mm; apex is at y 20.38, not 24.0. The brief full size does NOT fit the slim body.

## Slim and emblem checks (from the opened pictures)
- Slim: yes, clearly slimmer than P132. Body is now 20 wide by 34 tall (about 0.59), close to the photo's tall drop; the smoothed shoulder has no sharp corner. Plainly: it is much closer to the photo, but the upper body under the neck still reads a little broad and shield-like compared with the photo's tighter pointed leaf.
- Emblem at full size: NO. It sits small in the middle of the glass at scale 0.46 (lines 0.32 mm, emblem about 7.2 mm wide) because the slim glass is only about 7.8 mm half-width and the triangle at +-7.5 mm with 1.5 mm margin cannot fit. It also sits low (y 13.1..20.4) and the reflection band touches its apex.

## What still does not match
- Emblem at scale 0.46, not full size; lines 0.32 mm; sits lower than the brief apex y 24; gradient still weak, white cores.
- Shoulder still slightly broad; photo leaf is more pointed near the top.
- Bail 7.0 mm is wider than the 6.17 mm neck; neck is 6.17 mm, not 5.8 mm.
- Ring overlaps lower bail face in front view and hangs 0.3 mm below the bail.
- Side view: raised emblem edge glows as a bright white block.
- Body-only pendant: no side pad, right module or chain.

## Slowest step
Six-body mesh build plus four renders, 27 s per run; I ran it twice (first patch and run passed directly). Report about 1.5 minutes after the clock start.
