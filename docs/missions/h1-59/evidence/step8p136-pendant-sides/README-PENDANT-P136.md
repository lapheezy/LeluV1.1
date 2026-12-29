# P136 — left EEG SENSOR strip and right micro-controller module (guard PASS)

Clock start 2026-12-20T16:09:33Z. Branch `mission/vest-pendant-looks` from `c9c6a902`. Pendant only. No vest files, Neko, Cosmos branch or old evidence touched.

## Guard: PASS
- Total height 40.0 mm, body 34.0 mm, body widest 20.0 mm (limit 20.0 +-0.2), overall width with side parts 28.31 mm (about 27.5), depth 9.5 mm (limit 9.9), frame 1.6 mm.
- 10 bodies, all watertight, 0 open / 0 non-manifold / 0 zero-area faces, 1 shell each: frame, black inset, back plate, bail, jumper ring, emblem, eeg strip, module, screw a, screw b.
- Both side parts sit on the frame with overlap (strip overlaps frame area 3.73 mm2, module 31.2 mm2, both share frame z range): no gap, no float.
- Emblem margin 0.832 mm >= 0.8; all six pictures opened (front, side, 3q, vs photo, zoom strip text, zoom module).

## What was built
- Left EEG strip: flat copper plate 4.5 x 18.0 mm, 1.2 thick (z -0.6..0.6), corner r 1.0, y 14.47..32.58, x -15.31..-6.87, tilted 14.57 deg to follow the left frame side at y 24, inner face pushed 0.35 mm into the frame for 0 gap. Text "EEG SENSOR" drawn on its outer face in the render, 1.4 mm letters, bottom to top. NOTE: the text is a render overlay, NOT cut 0.25 mm into the STL (no font geometry in the mesh).
- Right module: copper block 8.0 wide (x 5.0..13.0, 3.0 beyond frame max x 10), 14.0 tall (y 10..24), 3.0 thick (z -1.0..2.0), corner r 1.0. Two screw heads r 1.2, proud 0.4 (z 2.0..2.4) at (9.0, 14.0) and (9.0, 20.0), each with a slot 1.2 x 0.25 cut full depth 0.4, rotated 25 deg.
- Body outline, glass, emblem, bail and ring unchanged from P135.

## Two checks (from the opened pictures)
- Text legible: YES in the zoom. "EEG SENSOR" reads bottom to top, letters about 1.4 mm tall, clear groove look with a light lower edge. It is a render overlay, not a geometric cut in the STL. The text sits toward the outer (left) edge of the strip, not centred on the face.
- Parts sit on the frame: YES. The strip hugs the left shoulder and its inner edge goes under the copper frame edge by 0.35 mm; the module body is flush into the right side of the frame (x from 5.0, frame reaches x 10). Both overlap the frame in xy and z, so there is no gap and no float. In the front view the strip's top-right corner meets the frame shoulder; it reads as a separate plate beside the frame, tilted 14.6 deg, similar to the photo.

## What still does not match
- Engraved text is a render overlay only; STL strip face is plain.
- Strip is a straight plate on a curved side: it touches the frame around y 21..27 and its ends standing clear of the frame (in air) like the photo, but the brief's y 14..32 flush fit is not fully possible on the curved side.
- Text not centred on the strip face; placed near its outer edge.
- Module screws already sit on the module face as separate bodies; slots are through the 0.4 mm screw top (not a shallow 0.25 mm slot).
- Emblem still scale 0.58, sits low; ring overlaps lower bail face; no chain; side view emblem edge glows bright.

## Slowest step
Ten-body mesh build plus six renders (two zooms at 44 px/mm, one 1057 px wide), 39 s per run; I ran it three times (two strip placement fixes). Report about 3.5 minutes after the clock start.
