# P138 — bigger emblem, cyan to violet with no white (guard PASS)

Clock start 2026-12-20T16:21:00Z. Branch `mission/vest-pendant-looks` from `8b509283`. Pendant only. No vest files, Neko, Cosmos branch or old evidence touched.

## Guard: PASS
- Total 40.0 mm, body 34.0 mm, body widest 20.0 mm (limit 20.0 +-0.2), overall width 23.77 mm (limit 25.5 or less), depth 9.5 mm (limit 9.9), frame 1.6 mm.
- 10 bodies, all watertight, 0 open / 0 non-manifold / 0 zero-area faces, 1 shell each.
- Emblem clear black margin 0.682 mm (limit 0.6 mm or more), inside the glass: pass.
- All seven pictures opened: front, side, three-quarter, vs photo, zoom emblem, zoom strip text, zoom module.

## What was built
- Emblem shape: apex y 23.0, base corners +-6.5 at y 11.0, circle r 5.6 at y 15.5, vertical line (0,23)-(0,9), horizontal +-5.6 at 15.5, lower half-ellipse centre (0,13.0) rx 4.8 ry 2.4, baseline +-6.5 at 11.0; line width 0.55 mm.
- Fit: auto search over pivot y 15..21 and scale, margin target 0.6 mm, picked the largest fitting emblem. Result: pivot y 21.0, scale 0.56, margin 0.682 mm. On screen: x +-3.79 mm, y 14.13..22.27, line width 0.55 x 0.56 = 0.31 mm. Apex lands at y 22.3, base corners at +-3.6 mm around y 14.4, circle r 3.1 at y 16.6.
- Colour: smooth blend (smoothstep) across the emblem height from #7B4BD8 at the bottom to #2FC2F0 at the top; no white core (old +0.18 white add and white max removed); glow halo softer (0.55 tight + 0.30 soft) so the cyan stays the brightest part and never reaches white.
- Emblem depth recessed inside the glass as before (top at glass top + 0.25, max z 4.75). Everything else (body, glass, side parts, bail, ring) unchanged. A 0.03 mm buffer cleanup of the emblem polygon was needed to keep it watertight (3 non-manifold edges without it).

## Size and colour checks (from the opened pictures)
- Nearly fills the glass: partly. It is bigger and higher than P137 (x +-3.79 against +-3.38, y up to 22.3 against 19.7), sits in the upper-middle of the glass and reads as the main feature. It does NOT nearly fill the glass: the brief target at full scale would put the base corners at +-6.5 mm on a glass that is only 4.9 mm half-wide at y 14, so only scale 0.56 fits with 0.6 mm margin. It covers about half the glass width and its base sits near mid-height, while the photo emblem reaches from upper third to lower third.
- Colours cyan to violet with no white: YES. Zoom shows clear #2FC2F0 cyan at the apex blending smoothly to #7B4BD8 violet at the baseline and arc; no white core, no white edge; the glow halo is blue/violet tinted and the brightest point is the cyan apex. The white glass reflection band passes just behind the apex and lightens that area slightly, but the emblem pixels stay coloured.

## What still does not match
- Emblem scale 0.56, line width 0.31 mm; target 0.55 mm and +-6.5 mm base do not fit the slim glass.
- The white reflection band crosses behind the emblem apex and washes the top of the emblem slightly.
- Body is still narrower than the photo leaf; top corners slightly wide.
- Ring still overlaps the lower bail face and hangs 0.3 mm below the bail; no chain.
- Side view: raised emblem edge shows as a bright cyan/violet bar; text pocket edges stair-stepped.

## Slowest step
Emblem fit search (7 pivots x 2 scale passes) plus ten-body build and seven renders, 50 s per run; I ran it four times (a globals bug, then an emblem non-manifold fix with a 0.03 mm buffer cleanup). Report about 3.5 minutes after the clock start.
