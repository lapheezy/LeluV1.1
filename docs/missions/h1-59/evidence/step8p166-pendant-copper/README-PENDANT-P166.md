# P166 — dark warm copper, patina, heavier chain, deeper glass (guard PASS)

Pendant only. Geometry unchanged except chain link wire and outer size as asked: body outline, glass contour, emblem shape and scale, bail, ring, strip, module, depth 9.5, frame bevel are the same as P165. Head `262ca69e`. Clock started 19:33:16Z, stop 19:37:16Z, report 19:37Z (on time; one 138 s run).

## Guard: PASS
- Total 40.0 (40.0 +-0.1): pass. Depth 9.5: pass.
- Body-to-photo mean 0.097 (limit 0.10), largest 0.593 (limit 0.65): pass.
- Chain wire 0.7 (0.7 +-0.1): pass. Chain outer 2.6 wide x 3.4 tall per link, 63 links, gap 0.0, strand rise 62.48 mm (>= 60): pass.
- 73 bodies watertight: pass.
- Bail 4.6/1.5, ring outer 3.4, hole open, ring/bail 0 (z gap 0.3): pass. Chain hook link touches ring by design (27 sampled vertices).

## Material settings
- Copper: base #8B5A3C, roughness 0.42, metallic 1.0. Soft key light from upper left + soft fill; bright cream edge highlight along the bevel (0.36 * (1 - ndv)^2.4) plus broad sheen.
- Recess copper #5C3626, soft blend, up to 0.88 blend strength: band next to glass (0.55 mm wide), under bail foot (ring 0.60 mm around foot), behind strip and module (0.55 mm rim), lower part of strip and module, and inside the engraved EEG SENSOR letters (letter colour changed from #46260E to #5C3626).
- Patina #6B4A32: lower third of frame (soft blend from y 16 down to y 3), max 0.55 mix.
- Chain: same copper shader and key light as frame; wire 0.7 mm (up from 0.6), outer 3.4 x 2.6 mm, 63 links, same V (10 deg) and pitch 2.0, rise 62.48 mm, chain top y 102.48.
- Glass: base #05070B, dome highlight #16202C, roughness 0.15; tighter, slightly lower specular (1.30 * ndhk^300) and dimmer upper reflection band (0.55). Emblem unchanged: cyan #2FC2F0 to violet #7B4BD8, no white core.

## Pictures (opened)
P166-front.png, P166-side.png, P166-three-quarter.png, P166-front-vs-reference.png, P166-overlay.png, P166-zoom-copper-frame.png, P166-zoom-bail.png, P166-zoom-glass-oval.png.

## Plain answer
- Copper colour: now dark warm brown copper with darker recesses next to the glass, under the bail foot and behind the strip and module; lower frame reads a bit darker and brown-green (patina). Compared with the photo it is much closer, still a little more even and less mottled than the photo, and the highlight along the bevel is brighter.
- Chain weight: yes, heavier than P165. Wire 0.7 and outer 3.4 x 2.6, dark copper finish like the frame; in the front picture the chain reads similar in weight and tone to the photo chain.

## What still does not match
- Photo copper is a little more mottled and warmer in lit areas; our patina is a smooth gradient, not blotchy.
- Tabs sit lower than the photo; strip lettering edges rough; fine frame wall bands remain in the side view.

## Slowest step
The single 138 s job run (per-vertex recess distance loops). Report on time.
