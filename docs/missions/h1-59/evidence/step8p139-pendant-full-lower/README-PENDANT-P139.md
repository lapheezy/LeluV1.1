# P139 — fuller lower body, wider glass, emblem at scale 0.8 (guard PASS)

Clock start 2026-12-20T16:26:33Z. Branch `mission/vest-pendant-looks` from `7881a9d8`. Pendant only. No vest files, Neko, Cosmos branch or old evidence touched.

## Guard: PASS
- Total 40.0 mm, body 34.0 mm, body widest 20.0 mm (limit 20.0 +-0.2), width at y 18 = 19.449 mm, width at y 11.3 = 15.842 mm (limit at least 12.6), overall width 25.08 mm (limit 25.5 or less), depth 9.5 mm (limit 9.9), frame 1.6 mm.
- 10 bodies, all watertight, 0 open / 0 non-manifold / 0 zero-area faces, 1 shell each.
- Emblem margin 0.726 mm (limit 0.6 or more) and emblem scale 0.8 (limit 0.62 or more): pass.
- All five pictures opened: front, side, three-quarter, vs photo, zoom emblem.

## What was built
- Outline: right half from the three given Beziers (0,0)-(9.6,18.0)-(9.8,26.5)-(3.0,34.0), mirrored; tip rounded r 1.2 for the 39.8 deg tip tangent (centre (0, 1.562), tangent points +-0.768, 0.640); x scaled by 10.0/raw max 9.931 = 1.007 to widest 20.0 mm; y normalized to body 0.0..34.0. Neck at y 34 is 6.83 mm.
- Measured body widths after scaling: widest 20.0 mm near y 19-25; at y 18 = 19.449 mm; at y 11.3 = 15.842 mm (was 11.8 mm in P138, 0.47 of widest; now 0.79 of widest at two thirds down, photo 0.63).
- Frame, glass, back plate follow the new outline (glass x +-7.8). Emblem refit at the same 0.6 mm margin target: auto search gives scale 0.80 at pivot y 21.0, margin 0.726 mm. On screen: x +-5.49 mm, y 11.11..22.89, line width 0.55 x 0.80 = 0.44 mm.
- Side parts follow the wider frame automatically: strip overlap 1.15 mm (x -11.63..-8.01), module pushed in to 1.735 mm overlap so its outer edge stays at x 13.45 (overall 25.08 <= 25.5). Bail, ring, depth, frame, colours unchanged.
- Fixes during the turn: bottom tip arc points were appended in reverse order (self-intersecting loop, height 39.7); reversed; emblem polygon cleanup raised to 0.05 mm for watertightness.

## Checks (from the opened pictures)
- Lower sides fuller like the photo: YES. The sides now run almost straight from the tip up to y 18-26 instead of pinching in at mid height; the body reads as a full shield/leaf with a dome to the neck, much closer to the photo. Still a little fuller than the photo at two thirds down (0.79 against 0.63), so the lower body is even wider than the photo now.
- Emblem bigger: YES. Scale 0.80 (was 0.56), on screen x +-5.49 and y 11.11..22.89 (was +-3.79 and 14.13..22.27); it now spans nearly the full glass width, cyan #2FC2F0 top to violet #7B4BD8 bottom, no white.

## What still does not match
- Body at two thirds down is 15.84 mm (0.79 of widest), wider than the photo's 0.63; width at y 18 is 19.45, not exactly 20.0 (widest 20.0 sits near y 19-25).
- Emblem apex tip has a small notch and slight jagged edges from the 0.05 mm polygon cleanup; reflection band still crosses the apex.
- Ring still overlaps the lower bail face and hangs 0.3 mm below the bail; no chain.
- Side view: raised emblem edge shows as a bright cyan/violet bar; text pocket stair-stepped; screws faceted.

## Slowest step
Emblem fit search plus ten-body build (0.07 mm text strip) and seven renders, 58 s per run; I ran it five times (patch index, LineString scoping, reversed tip arc, emblem non-manifold, then the clean pass). Report about 4.5 minutes after the clock start.
