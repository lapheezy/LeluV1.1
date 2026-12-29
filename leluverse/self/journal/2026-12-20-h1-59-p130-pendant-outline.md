---
date: 2026-12-20
title: H1-59 P130 pendant Bezier outline and ring in front of the bail
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# P130 — pendant Bezier outline and ring in front of the bail

Clock start 2026-12-20T15:44:03Z. Branch `mission/vest-pendant-looks` from 8f85e021. Pendant only.

## What was done
- Body outline: right half from the three cubic Beziers given, mirrored; bottom point rounded with an r 1.0 arc between the tangent points; loop shifted and stretched so body y is 0.0..34.0. Widest 25.08 mm near y 24.
- Frame, black glass, back plate follow the new outline; glass crown kept at +0.95; bezel flat face, step and 0.6 groove unchanged; emblem kept at scale 0.62 (margin 2.41 mm).
- Ring moved to centre (0, 34.9, 2.6), z 1.9..3.3, 0.7 mm in front of the bail face; ring bottom y 32.2 (0.3 mm below bail bottom 32.5); render draws a soft drop shadow of the ring on the bail and frame.
- Guard passed: 40.0 x 25.08 x 9.5 mm, body 34.0, frame 1.6, six watertight one-shell bodies. Four pictures opened.

## What went wrong
- Two patch index errors (comment label changed from P129 to P130 before the search); fixed with a patch file.
- Rounded tip first sat at y 0.127 giving 39.87 mm; fixed by shift+stretch of the loop y to 0..34.
- Ring bottom is 0.3 mm below the bail, not 0.4, with centre 34.9 and 5.4 OD.

## What still does not match
- Ring overlaps lower bail face in front view; hangs 0.3 mm below bail.
- Top shoulders still slightly square; photo top more pointed.
- Emblem gradient weak (unchanged this turn); side view emblem edge glows bright.
- No side pad, module or chain.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p130.py`.
