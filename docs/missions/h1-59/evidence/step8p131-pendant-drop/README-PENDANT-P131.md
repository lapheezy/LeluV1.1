# P131 — narrow-top Bezier drop outline (guard PASS)

Clock start 2026-12-20T15:50:19Z. Branch `mission/vest-pendant-looks` from `6b53edb7`. Pendant only. No vest files, Neko, Cosmos branch or old evidence touched.

## Guard: PASS
- Total height 40.0 mm (body y 0.0..34.0, bail y 32.5..40.0), body 34.0 mm, width 25.0 mm, depth 9.5 mm (limit 9.9), frame 1.6 mm.
- Six bodies, each 0 open / 0 non-manifold / 0 zero-area faces and 1 shell:
  - part-frame y 0.0..34.0 x +-12.5 z -3.65..3.95; part-black-inset y 3.25..31.80 x +-10.3 z max 4.50; part-back-plate y 0.0..34.0 z -4.75..-3.65; part-bail y 32.5..40.0 x +-3.5 z +-1.2; part-jumper-ring y 32.2..37.6 z 1.9..3.3; part-emblem y 12.07..21.26 x +-4.55 z 3.2..4.75.
- Emblem inside the new glass with 1.55 mm clear black margin (needs 1.5 mm).
- Four pictures rendered and opened: front, side, three-quarter, front beside photo.

## What was built
- Outline: right half from the three given Bezier segments (0,0)-(12.2,20.0)-(5.4,32.9)-(0,34), mirrored, bottom rounded r 1.0. Raw widest half-width was 12.39 mm (24.78 mm); scaled x by 1.0089 to make the widest width exactly 25.0 mm. y shifted and stretched to 0.0..34.0.
- Frame, glass, back plate, bail and ring built from the unchanged rules; bail 7.0 mm wide at y 32.5..40.0; ring same centre (0, 34.9, 2.6).
- Emblem: same shape and code, but the glass is narrower at the top, so the auto-fit scale went from 0.62 to 0.58 (margin 1.55 mm). Emblem is now y 12.07..21.26.

## Top check (from the opened pictures, front and front beside photo)
The top is narrower than P130 and the body now reads more like a drop than a shield, but it is NOT yet the photo's soft point: in the front view the top is still a broad rounded dome arc across x about +-8.5 at y about 30, and the shoulders under the bail are still rounded, not a clear point. In the photo the shoulders run almost straight to a tight soft point at the bail. So: a better drop, still not a drop point.

## What still does not match
- Top: still a broad dome arc, not a soft point; shoulders still rounded.
- Emblem shrank to 0.58 scale (from 0.62) to keep the 1.5 mm margin in the narrower glass; gradient still weak and white-cored.
- Ring overlaps the lower bail face in front view and hangs 0.3 mm below the bail.
- Side view: raised emblem edge glows as a bright white block.
- Body-only pendant: no side pad, right module or chain.

## Slowest step
Six-body mesh build plus four renders, 30 s per run; I ran it twice (first patch and run passed directly). Report about 1.5 minutes after the clock start.
