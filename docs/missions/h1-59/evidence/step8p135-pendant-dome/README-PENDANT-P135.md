# P135 — domed top and larger emblem (guard PASS)

Clock start 2026-12-20T16:05:04Z. Branch `mission/vest-pendant-looks` from `3553dd74`. Pendant only. No vest files, Neko, Cosmos branch or old evidence touched.

## Guard: PASS
- Total height 40.0 mm (body y 0.0..34.0, bail y 32.5..40.0), body 34.0 mm, widest 20.0 mm (limit 20.0 +-0.2), depth 9.5 mm (limit 9.9), frame 1.6 mm.
- Six bodies, each 0 open / 0 non-manifold / 0 zero-area faces and 1 shell:
  - part-frame y 0.0..34.0 x +-10.0; part-black-inset y 3.67..31.80; part-back-plate y 0.0..34.0; part-bail y 32.5..40.0 x +-3.5; part-jumper-ring y 32.2..37.6 z 1.9..3.3; part-emblem y 11.75..19.67 x +-3.38 z 3.2..4.75.
- Emblem clear black margin 0.832 mm (guard needs 0.8 or more), inside the glass: pass.
- Four pictures rendered and opened.

## What was built
- Top: second Bezier replaced by the domed curve (9.6, 27.0)-(9.8, 31.6)-(6.8, 34.0)-(3.0, 34.0). Bottom segment unchanged (0,0)-(9.6,27.0). Mirrored, tip r 1.0, x scaled to widest 20.0 mm, body y 0.0..34.0. Neck at y 34 is 7.11 mm (wider than before because the dome curve reaches the neck from further out).
- Emblem: same shape as P134 (apex 22, base corners +-5.5 at y 13.5, circle r 5.0 at y 15, lower arc, lines 0.6 mm), margin lowered from 1.5 to 0.8 mm; auto-fit gives scale 0.58 (was 0.46), margin 0.832 mm. Line width 0.6 x 0.58 = 0.35 mm. Emblem spans x +-3.38 mm, y 11.75..19.67.
- Frame, glass, back plate, bail (7.0 wide) and ring (centre 0, 34.9, 2.6) unchanged in rule and follow the new outline.

## Dome and emblem checks (from the opened pictures)
- Dome: YES. The top now arcs up smoothly from the shoulder at y 27 to the neck; there is no flat shoulder bar and no corner at the shoulder. It reads as a rounded dome/leaf top, close to the photo, though the top corners at the widest point are still a little wide compared with the photo's tighter leaf.
- Emblem nearly fills the glass: partly. The emblem is clearly bigger than P134 (scale 0.58, x +-3.38 mm against +-2.67 mm) and the gap to the glass edge is now under 1 mm. It does NOT nearly fill the glass like the photo: it covers about one third of the glass width and sits in the lower-middle of the glass, not the centre; the lines are 0.35 mm, not 0.6 mm.

## What still does not match
- Emblem still small relative to the photo emblem (scale 0.58, lines 0.35 mm); sits low (y 11.75..19.67); gradient weak with white cores.
- Top corners at the widest point slightly wide; photo leaf tighter.
- Neck 7.11 mm; bail 7.0 mm about equal to the neck.
- Ring overlaps the lower bail face in front view and hangs 0.3 mm below the bail.
- Side view: raised emblem edge glows as a bright white block.
- Body-only pendant: no side pad, right module or chain.

## Slowest step
Six-body mesh build plus four renders, 25 s per run; I ran it twice (first patch and run passed directly). Report about 1 minute after the clock start.
