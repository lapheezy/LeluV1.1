---
date: 2026-12-26
title: "Big zodiac sign names on a clear band around the wheel"
by: Freebuff
commits: [73aa512, c756b5f, 4f1a691]
playbooks: []
---

Heru looked at the phone Cosmos zodiac twice. The first time he asked for sign names beside the glyphs.
The second time he said the names were still too small and sat on the star lines, and that he does not
know the glyphs yet, so the names must read as easily as the planet rows. He asked for at least 11 px
cap height at 390 px wide, full names, glyph above name on a clear band outside the star field, equal
spacing at 390x844 and 360x780, and the readout left as it was.

What I did:

- `src/app/scene/genesis/cosmos/ZodiacSky.tsx`: sign names are now fixed 15 px Noto Sans weight 600 DOM
  labels (measured cap height 11 px in the shots at both sizes), never scaled with camera distance.
  Each sign has its glyph in an 11 px box above the name in a 15 px line. On phones the constellation
  star figures are drawn smaller inside the ring (shell radius 44 instead of 66, bodies inside radius
  49, ring 52, ticks to about 53) so the names sit on clear sky outside the ring. Sign ring radius is
  88 on phones and 120 on wide screens. The backdrop sphere moved just behind the camera distance.
  Every sign keeps its data hooks (`data-zodiac-sign`, `data-zodiac-glyph`, `data-zodiac-name`).
- `src/app/scene/genesis/cosmos/zodiacView.ts`: the wheel view is now camera elevation 62°, azimuth
  294°, distance 500, look-at 45 units below the zodiac centre. Distance stays at 500: 540 put the
  camera inside another Cosmos object.
- `scripts/astro/capture-zodiac-readable.mjs`: proof shots and measurements at 390x844 and 360x780.
  It clears notifications before freezing the scene, hides the labels with a style rule for a matched
  labels-hidden frame, retries the pair if a drifting Cosmos object crosses the band, requires the ring
  to sit centred in the clear band before shooting, checks every sign box against all wheel pieces
  (ring, ticks, star lines, planet dots), and measures cap height from the screenshot ink as the
  longest unbroken run of inked rows of the capital letter.
- `ZodiacTransitDock.tsx` was not changed this round. The readout design and content are as Heru
  approved them.

Measured from the shots on the clean build of `4f1a691` at both sizes: 12 sign labels found; cap
height 11 px for all 12 names at 390x844 and 360x780; 0 sign-label overlaps, 0 label overlaps of any
kind, 0 clipped, 0 tab hits; 0 bright wheel pixels inside any sign box (nearest wheel pixel 13.6 px at
390 and 9.3 px at 360); equal spacing 26.68°–34.84°; clear band left/right/top/bottom 29.6/14.8/57.8/34.0
at 390 and 24.9/10.4/5.8/9.1 at 360 (the 5.8 px is with the tall 5-line Eagle Eye readout); nothing
over the workspace pill or composer; live dock bottom 548 vs pill 569 at 390 and 485 vs 504 at 360;
0 clipped text in the card; 12 cusps and 8 transits still render; page errors 0.

What went wrong: the first tries used 3D-scaled label text, which shrank with distance, and the star
figures reached into the label ring. Pulling the camera farther to make room (distance 540) moved it
inside a giant polyhedral Cosmos object. The first harness captures were also flaky: toasts landed in a
shot because clicks missed animating buttons, the labels-hidden shot was taken late enough that the
camera or a drifting object had moved, and a bright star speck below a name padded one cap-height
measurement. Freezing the scene animation loop, clearing toasts before freezing, hiding labels with a
style rule plus inline important visibility, and keeping only the longest unbroken ink run fixed all
three.

How you redo it: make a clean build of main, serve it with `vite preview` on 127.0.0.1:4173, then run
`ORIGIN=http://127.0.0.1:4173 OUT=docs/missions/zodiac-transits npx tsx scripts/astro/capture-zodiac-readable.mjs`.
Read `zodiac-readable-numbers-*.json`: `shotMeasure.items` holds each cap height, `shotMeasure.wheel`
holds the wheel pieces, sign-box overlaps and nearest gap, and `wheel.band` holds the clearances.
