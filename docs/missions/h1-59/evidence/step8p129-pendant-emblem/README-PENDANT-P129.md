# P129 — glowing emblem on the black inset (guard PASS)

Clock start 2026-12-20T15:39:02Z. Branch `mission/vest-pendant-looks` from `1aea1fc8`. Pendant only. No vest files, Neko, Cosmos branch or old evidence touched.

## Guard: PASS
- Total height 40.0 mm, body 34.0 mm, width 25.01 mm, depth 9.5 mm, frame 1.6 mm.
- Six bodies (P128 five plus part-emblem), each 0 open / 0 non-manifold / 0 zero-area faces and 1 shell:
  - part-frame y 0.0..34.0, part-black-inset y 2.40..31.83, part-back-plate y 0.0..34.0, part-bail y 32.5..40.0, part-jumper-ring y 31.1..36.5, part-emblem y 11.72..21.56.
- Emblem inside the glass: yes. Clear black margin from emblem edge to glass edge: 1.675 mm (>= 1.5).
- Two pictures rendered and opened: front at 20 px/mm, emblem zoom at 48 px/mm.

## What was built
- Emblem on the glass, z = glass top + 0.25 mm (top z max 4.75 at the crown), solid prism z 3.20..top.
- Parts: triangle apex (0,24) base corners (+-7.5, 9.5); circle centre (0,16.5) r 6.0; vertical line (0,24)-(0,8.5); horizontal line (-6,16.5)-(6,16.5); lower half-ellipse centre (0,13.5) rx 5.0 ry 2.6 opening up; baseline (-5,9.5)-(5,9.5).
- Lines 0.7 mm wide (0.35 buffer), cyan at the top to violet at the bottom, glow halo drawn with two gaussian blurs (0.9 mm and 1.9 mm sigma).
- Render: emblem pixels kept in a mask; halo = 0.75 x tight blur + 0.45 x soft blur of the emblem colour, added over the black glass.

## Spec conflicts and choices
- The brief triangle (base corners +-7.5 at y 9.5) does not fit on this body: the glass half-width at y 9.5 is about 5.4 mm, so the corners would sit on the copper bezel. I scaled the whole emblem about (0, 17) to 0.62 so it fits inside the glass with 1.675 mm margin. At 0.62 the line width is 0.43 mm, not 0.7 mm, and the emblem spans y 11.7..21.6 instead of 8.5..24.0.
- Raised emblem top (+0.25) would reach z 5.0 and break the 9.5 mm depth guard, so the glass dome crown went from +1.2 to +0.95 (glass top 4.50; emblem top 4.75). Everything else in the P128 body is unchanged.

## Checks (from the opened pictures)
1. Line width: the lines are thin and fine in the zoom, about 0.43 mm (1 pixel = 0.021 mm at 48 px/mm, lines about 20 px wide). Does NOT match the 0.7 mm brief because of the 0.62 emblem scale.
2. Glow: yes, a soft halo about 2 mm wide wraps every line, strongest around the apex where the glass reflection band adds brightness.
3. Gradient cyan to violet: weak. The halo reads pale cyan at the top and faint lavender at the bottom; the line cores are nearly white/pale blue from the added emissive core (+0.18 white and max with core), so the cyan-to-violet change is much less clear than in the photo.
4. All six parts present: yes. Triangle, circle, vertical and horizontal cross lines, lower half-ellipse arc inside the lower circle, and baseline on the triangle base are all visible.
5. Clear black margin: yes. At least 1.5 mm (measured 1.675 mm) of black glass shows all round the triangle.

## What still does not match
- Emblem is 0.62 scale of the brief coordinates; lines 0.43 mm instead of 0.7 mm, and it sits higher and smaller than specified.
- Colour gradient too weak; cores washed to white; should be clearly cyan at top to violet at bottom with a thinner bright core.
- The glass reflection band runs through the apex and washes the top of the emblem; in the photo the emblem sits on dark glass.
- Glass crown reduced to +0.95 mm (from 1.2) to keep depth 9.5 mm with the raised emblem.
- Body-only pendant: no side pad, right module or chain.

## Slowest step
Six-body mesh build plus the 48 px/mm zoom render (1033 x 1009 px), 22 s per run; I ran it three times (one import bug, then depth 9.75 mm from the +0.25 emblem over the 1.2 crown). Report about 3 minutes after the clock start.
