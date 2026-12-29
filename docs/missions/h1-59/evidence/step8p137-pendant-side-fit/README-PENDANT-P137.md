# P137 — small side parts pressed into the frame, text cut in the mesh (guard PASS)

Clock start 2026-12-20T16:16:19Z. Branch `mission/vest-pendant-looks` from `6adf5815`. Pendant only. No vest files, Neko, Cosmos branch or old evidence touched.

## Guard: PASS
- Total height 40.0 mm, body 34.0 mm, body widest 20.0 mm (limit 20.0 +-0.2), overall width with side parts 23.77 mm (limit 25.5 or less), depth 9.5 mm (limit 9.9), frame 1.6 mm.
- 10 bodies, all watertight, 0 open / 0 non-manifold / 0 zero-area faces, 1 shell each: frame, black inset, back plate, bail, jumper ring, emblem, eeg strip, module, screw a, screw b.
- Strip overlap with frame: minimum 1.15 mm along the whole height. Module overlap: minimum 1.2 mm along the whole height. Pass.
- Emblem margin 0.832 mm >= 0.8. All six pictures opened.

## What was built
- EEG SENSOR strip: flat copper plate 3.0 x 13.0 mm, 1.1 thick (z -0.55..0.55), corner r 0.8, y 14.64..27.63, x -11.51..-5.77, tilted 18.2 deg along the left frame side; inner face line pushed 1.15 mm into the frame along the whole 13 mm height.
- Text "EEG SENSOR" cut 0.20 mm deep INTO the strip mesh: top face z 0.55, letter floor z 0.35, 1.1 mm tall letters, one line, centred on the 3.0 mm face, bottom to top. Mask made with the OpenCV Hershey font at 30 px/mm and burned into the strip height field before meshing. Cut worked: strip is watertight with 0 open / 0 non-manifold / 0 zero-area faces and 1 shell. The render also shades the groove dark with a light lower edge for legibility.
- Module: copper block 5.5 x 9.0 mm, 2.4 thick (z -1.0..1.4), corner r 0.8, y 10.80..20.61, x 4.78..12.26, tilted 22.3 deg along the right frame side; inner face line pushed 1.2 mm into the frame along the whole 9 mm height.
- Screws: r 0.85, proud 0.4 mm (z 1.4..1.8), at y 14.5 and y 18.5 on the module centre line; slot 0.9 x 0.22 mm cut 0.3 mm deep (floor z 1.5) into the screw head mesh.
- Body outline, glass, emblem, bail and ring unchanged from P135/P136.

## Gap and text checks (from the opened pictures)
- Any visible gap: NO. In the front, side, three-quarter and both zooms the strip and module go under the copper frame wall with no air between part and frame; the strip inner edge is hidden behind the frame edge at every height, and the module meets the frame along its whole inner side. The two parts are smaller than P136 and sit tight on the frame wall like the photo.
- Text cut in the mesh: YES. "EEG SENSOR" is a real 0.20 mm recessed pocket in part-eeg-strip.stl (letter floor z 0.35 against top z 0.55), not only a render overlay. It reads clearly bottom to top in the zoom, centred on the face; pocket edges show slight stair-stepping from the 0.07 mm mesh grid.

## What still does not match
- Text pocket edges are stair-stepped (0.07 mm grid); letters look slightly rough up close.
- Screw heads are faceted at 0.07 mm grid and the slot is 0.3 mm deep in a 0.4 mm head (0.1 mm floor left), not a 0.3 mm screw with a visible bottom.
- Overall width is 23.77 mm, under the 25.5 limit; the parts are tilted along the curved frame so they add less than a square block would.
- Emblem still at scale 0.58 sitting low; ring still overlaps the lower bail face; no chain; side view emblem edge glows as a bright block.

## Slowest step
Ten-body mesh build (strip with 0.07 mm grid for the text cut, screws 0.07 mm grid) plus six renders, 45 s per run; I ran it three times (one screw non-manifold edge, then the clean pass). Report about 2.5 minutes after the clock start.
