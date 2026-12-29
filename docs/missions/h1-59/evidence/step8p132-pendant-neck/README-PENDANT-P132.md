# P132 — narrow neck at the bail, widest high (guard PASS)

Clock start 2026-12-20T15:53:12Z. Branch `mission/vest-pendant-looks` from `33008901`. Pendant only. No vest files, Neko, Cosmos branch or old evidence touched.

## Guard: PASS
- Total height 40.0 mm (body y 0.0..34.0, bail y 32.5..40.0), body 34.0 mm, widest 25.0 mm, neck 7.13 mm (limit 7.0 +-0.5), depth 9.5 mm (limit 9.9), frame 1.6 mm.
- Six bodies, each 0 open / 0 non-manifold / 0 zero-area faces and 1 shell: frame, black inset (y 3.09..31.80), back plate, bail (y 32.5..40.0, x +-3.5), jumper ring (y 32.2..37.6, z 1.9..3.3), emblem (y 11.69..21.41, x +-4.71).
- Emblem inside the new glass with 1.57 mm clear black margin (needs 1.5 mm).
- Four pictures rendered and opened.

## What was built
- Outline: right half from the three given Bezier segments (0,0)-(11.9,20.5)-(11.0,29.2)-(3.5,34.0), mirrored, bottom rounded r 1.0; the flat top of the loop closes the neck from (-3.5, 34) to (3.5, 34).
- Raw widest half-width was 12.27 mm, so x was scaled by 1.019 to make the widest width exactly 25.0 mm; the neck became 7.13 mm. y normalized to body 0.0..34.0.
- Frame, glass, back plate, bail and ring follow the new outline; bail stays 7.0 wide; ring keeps centre (0, 34.9, 2.6).
- Emblem auto-fit: started the search at full 1.0 scale; the largest scale that keeps 1.5 mm margin in the new glass is 0.60. It did NOT go back to 0.7 mm lines; lines are 0.42 mm wide.

## Neck and widest checks (from the opened pictures)
- Neck: YES, the top of the body now narrows to a flat neck 7.13 mm wide under the bail, with no round dome across the top. The copper frame follows the neck, and the bail sits directly on it.
- Widest part high: YES, the body is widest (25.0 mm) at about y 24 to 26, just under the shoulders, and tapers down to the tip; it no longer looks like a balloon wide at the top. Plainly: it is now a drop with a narrow neck and high widest point, though the shoulder at about y 29 is a little angular and the body still reads a bit shield-like next to the photo's slimmer leaf.

## What still does not match
- Shoulder corner near y 29 is slightly angular; photo shoulders are smoother and the body is slimmer overall.
- Emblem at scale 0.60 (0.42 mm lines), not 0.7 mm; gradient still weak with white cores.
- Ring still overlaps lower bail face in front view and hangs 0.3 mm below the bail.
- Side view: raised emblem edge glows as a bright white block.
- Body-only pendant: no side pad, right module or chain.

## Slowest step
Six-body mesh build plus four renders, 32 s per run; I ran it three times (neck measurement bug twice: 7.61 then 1.81, fixed to 7.13). Report about 2.5 minutes after the clock start.
