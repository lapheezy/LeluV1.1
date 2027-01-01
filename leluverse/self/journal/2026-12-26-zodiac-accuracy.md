---
date: 2026-12-26
title: "The zodiac now uses the real sky: positions, rising sign and houses, measured"
by: Claude (Freebuff)
commits:
playbooks: zodiac-accuracy
---

Heru said the zodiac had disappeared from the cosmos and was not accurate: you should hold the Earth and
the constellations inside the zodiac, with the current natal transit, accurate down to the hourly rising
sign and its degrees.

What I found: `ZodiacObservatory.ts` was a "simplified ephemeris" (mean orbits, a 40.7N/74W default, houses
made by adding 30 degrees to the Ascendant, the Midheaven fixed 90 degrees after it) and nothing in the app
even created it. The cosmos planets just spun at made-up speeds.

What I did (this piece is the maths; the cosmos scene and the live panel follow in later commits):

- `src/core/astro/ephemeris.ts`: apparent geocentric longitude and latitude of date for Sun, Moon and the
  eight planets with the free MIT package `astronomy-engine` (offline, no API). Ascendant and Midheaven from
  true local sidereal time (GAST with nutation) and the true obliquity; Placidus houses solved by iterating
  the semi-arcs, refusing honestly (Porphyry, with a note) inside the polar circles where Placidus does not exist.
- Measured against JPL Horizons (DE441), 63 instants 1960-2060: worst error Moon 23.7 arcsec, Neptune 17.9,
  Venus 13.5, everything else under 11. Against the Swiss Ephemeris over 240 place-and-time cases: Ascendant
  0.36 arcsec, Midheaven 0.13, Placidus cusps 0.36. At London on 26 Dec 2026 she reaches 0 Aries rising at
  11:40:32.96 UT; so does the Swiss Ephemeris.
- `src/core/astro/natal.ts`: birth date, time and place with an IANA time zone, stored on the device only,
  validated, never defaulted. `liveSky.ts` is one shared clock that recomputes every 10 s, when the tab comes
  back, and when the natal or observer place changes.
- `src/core/astro/constellations.ts` plus the bundled Hipparcos figures: the twelve zodiac constellations
  (and Ophiuchus) rotated to the ecliptic of today. Regulus is at 0 Virgo 12 minutes now, in the constellation
  Leo: the figures have slid about 24 degrees from the tropical signs, and that is the true picture.

What went wrong: the first rising-sign test compared me with myself. I replaced it with a reference taken
from the Swiss Ephemeris at the crossing second. `pyswisseph` would not build here (no Python.h), so I
compiled `swetest` straight from its sdist (see `scripts/astro/make-swiss-house-reference.mjs`).

How you redo it: run the `zodiac-accuracy` playbook; it prints the errors offline from the committed
fixtures. The Swiss Ephemeris is AGPL, so only its printed numbers are kept in the repo, never its code.
