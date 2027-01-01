---
date: 2026-12-26
title: "The zodiac is back in the Cosmos, with Earth and the real constellations, live"
by: Claude (Freebuff)
commits:
playbooks: zodiac-accuracy
---

Heru: "the zodiac has disappeared from the cosmos and it is not accurate ... the earth and constellations
setup within the zodiac at the current natal transit ... accurate to match the transits down to the hourly
rising sign and degrees."

Why it had disappeared on a phone: the phone budget mounts only a lean Cosmos (your real objects), and the
old zodiac lived only in the full one. The Cosmos map's "Zodiac" button also went through
`window.__cosmosCamera`, which the lean Cosmos never mounts, so on a phone it did nothing.

What I did:

- `ZodiacSky.tsx` (mounted in both the full and the lean Cosmos): Earth at the centre of the ring, tilted by the
  true obliquity and turning with true Greenwich sidereal time, with a pin where you stand; the 12 signs as a
  ring with 5-degree ticks; every body at its TRUE longitude and latitude (radii are compressed for legibility,
  angles are exact); the Ascendant, Midheaven, Descendant and IC drawn on the ring; the 12 zodiac constellations
  and Ophiuchus as real star figures at their ecliptic place today. Because of precession they sit about 24
  degrees from the signs of the same name (Regulus, in Leo, is at 0 Virgo 12 minutes). I label that, I do not hide it.
- `ZodiacTransitDock.tsx`: appears when the camera is near the zodiac and looking at it (or on the
  `lelu-zodiac-open` event, which also flies the camera there; the Cosmos map's Zodiac button now sends it).
  Rising sign with degrees, minutes and seconds in its header; every body to the minute with retrograde and
  natal house; "Place, houses, natal" for the observer place, birth data and transits to the natal chart.
- Nothing is invented. There is no stored birth data in this app, so the natal chart stays empty until Heru
  enters it in the dock; the rising sign needs a place, and shows "set your place" until one is given.

What went wrong on the way: headless Chromium here had no system libraries or fonts, so my first shots had no
text at all; I fetched the libraries and fonts into /tmp (no root) and kept the recipe in
`scripts/astro/capture-zodiac.mjs`. The phone Cosmos draws over a DOM sky, so I added a dark backdrop that is on
only while the camera is at the zodiac. The first camera flight was pulled back by autonomous drift until the
flight claimed the camera the way other reveals do.

How you redo it: open the Cosmos map and press "Zodiac", or dispatch `lelu-zodiac-open`. Accuracy: run the
`zodiac-accuracy` playbook.
