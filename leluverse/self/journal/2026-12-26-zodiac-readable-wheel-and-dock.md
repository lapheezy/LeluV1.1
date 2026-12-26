---
date: 2026-12-26
title: "Zodiac on a phone reads whole: sign names with every symbol and an airy live readout"
by: Freebuff
commits: [48e02dc]
playbooks: []
---

Heru opened the Cosmos zodiac on his iPhone and said it looked boxed and crammed. He does not know
all the zodiac glyphs yet, so he asked for the sign names next to the symbols and for room to read
everything. He asked for no change to the astronomy numbers, the Earth, the constellations, the dial,
Eagle Eye, the pendant or the vest.

What I did:

- `src/app/scene/genesis/cosmos/ZodiacSky.tsx`: every one of the twelve signs now carries its glyph
  with the whole sign name directly beneath it, on the outer edge of the ring. Sign names show in
  every build, including the lean phone Cosmos. On a phone (narrower than 720 px) the secondary wheel
  text is hidden so no label can collide: constellation names, star names, planet glyph labels and
  the ASC/MC/DSC/IC tags. The constellation figures, stars, Earth, the coloured body dots at their
  true longitudes and the ring markers stay. Desktop keeps the labels. No ecliptic longitude, angle
  or house number changed.
- `src/app/scene/genesis/cosmos/zodiacView.ts`: the camera look-at point moved from 8 to 40 units
  below the zodiac centre. The wheel now sits in the free band between the top readout and the
  workspace pill on a phone, so nothing sits over the chat bar. The camera position is unchanged.
- `ZodiacTransitDock.tsx`: removed the border and the boxed grid. The live sky and the natal chart
  are single-column lists with air and the sign name written out on every planet row
  (for example `☉ Sun  4°48′ ♑ Capricorn  H8`). House cusps and live transits are still all there,
  but behind one "Show house cusps and transits" button so the first screen is not crammed. The card
  now measures the workspace pill and the composer and stops 10 px above them, so it never covers
  the chat bar or the composer. All facts and data-testids are kept.
- `CosmosLayer.tsx`: comment only; the lean comment no longer says sign names are hidden.
- `scripts/astro/capture-zodiac-readable.mjs`: proof shots at 390x844 and 360x780, plus label and box
  measurements written to `zodiac-readable-numbers-<w>x<h>.json`.

Measured on the clean build of `48e02dc` at 390x844 and 360x780: 12 sign labels found with both
glyph and whole name, 0 sign-label overlaps, 0 label overlaps of any kind on the wheel, 0 clipped
text in the card, dock bottom 545 vs workspace pill top 566 (390) and 481 vs 502 (360). 12 house
cusps and 8 live transits still render.

What went wrong: nothing in the maths. The first capture runs were slow and sometimes got a moving
camera because the harness fired the open event before the scene was ready; the final script waits
for the wheel labels to frame before each shot. The dock height used a hard-coded bottom reserve and
sat 4 px over the workspace pill; it now reads the pill and composer rectangles directly.

How you redo it: make a clean build of main, serve it with `vite preview` on 127.0.0.1:4173, then run
`ORIGIN=http://127.0.0.1:4173 OUT=docs/missions/zodiac-transits npx tsx scripts/astro/capture-zodiac-readable.mjs`.
Read the `zodiac-readable-numbers-*.json` files for the overlap and clearance numbers.
