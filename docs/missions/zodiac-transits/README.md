# Zodiac transits: proof shots and measured accuracy (2026-12-26)

Every picture carries the stamp `LÉLU 66eb77f · main · production · built 2026-12-26 01:35Z`: built with
`vite build` from a clean checkout of main at `66eb77f0` (no tracked changes, branch `main`), served with
`vite preview`, phone viewports 390x844 and 360x780, touch input. Software WebGL reporting a phone-class
renderer name; fonts are Noto/DejaVu (this machine has no system fonts). Recipe: `scripts/astro/capture-zodiac.mjs`.

The observer place is a **TEST place (Greenwich, 51.4779°N 0°)** written into the page's storage by the capture
script. It is nobody's real place and no birth data is entered: LÉLU shows "set your place" and no natal chart
until Heru enters his own.

| shot | what it shows |
|---|---|
| `zodiac-sky-390x844.png`, `zodiac-sky-360x780.png` | the zodiac ring with sign glyphs, 5° ticks, the 13 constellations the ecliptic crosses as real star figures at their true ecliptic places, Earth inside the ring, every body at its true longitude with its degree and minute, ASC/MC/DSC/IC on the ring, and the rising sign with degrees in the card header |
| `zodiac-readout-*.png` | the card opened: rising sign to the arcsecond, Midheaven, all ten bodies to the minute with retrograde marks |
| `zodiac-birth-form-*.png` | the empty birth-data form (date, time, place with a Find button, latitude, longitude, time zone). Nothing is pre-filled |
| `zodiac-numbers-*.json` | the numbers the page showed in that run |
| `page-vs-horizons.json` | those page numbers against JPL Horizons at the same instant |

## Measured accuracy

Positions are apparent geocentric ecliptic longitudes of date (the tropical zodiac), from `astronomy-engine`
(MIT, offline). Reference: NASA/JPL Horizons, DE441, quantity 31.

* 63 instants 1960-2060, every body: worst error **Moon 23.7″**, Neptune 17.9″, Venus 13.5″, Uranus 11.0″,
  Saturn 10.3″, Jupiter 7.0″, Pluto 5.7″, Mercury 5.0″, Mars 4.0″, Sun 1.8″. Goal was one arcminute (60″):
  met by a factor of 2.5 for the Moon and 3 or better for everything else.
* The numbers the page displayed in the 390x844 shot (2026-12-26T01:36:23.291Z), against Horizons at the same
  instant: worst **11.04″**.
* Ascendant, Midheaven and Placidus cusps against the Swiss Ephemeris, 240 place-and-time cases (12 places incl.
  Sydney, Quito, Reykjavik, Tromsø; 24 consecutive hours at three places in December and June): Ascendant
  0.36″, Midheaven 0.13″, cusps 0.36″. For the shot above the page said Ascendant 20°11′34″ Libra and the
  Swiss Ephemeris says 200.19210° = 20°11′32″ at the whole second 01:36:23 (the page's instant was 0.29 s later,
  and the Ascendant moves 15″ a second).
* Rising-sign hour check: London, 26 Dec 2026, Aries reaches the eastern horizon at **11:40:32.96 UT** in both.
* Inside the polar circles Placidus does not exist; the card says so and uses Porphyry (8 of the 240 cases).

Not measured: Chiron, nodes and asteroids are not shown; true proper motion of the constellation stars is
ignored (under 1′ over a lifetime for the bright ones).

Page numbers at 390x844 against Horizons:

| body | page | Horizons | error |
|---|---|---|---|
| sun | 4° Capricorn 16′ 31″ | 274.2752967° | 0.07″ |
| moon | 2° Leo 45′ 29″ | 122.7571964° | 3.09″ |
| mercury | 0° Capricorn 28′ 27″ | 270.4746184° | 1.63″ |
| venus | 17° Scorpio 41′ 59″ | 227.6998412° | 0.43″ |
| mars | 9° Virgo 00′ 14″ | 159.0040845° | 0.7″ |
| jupiter | 26° Leo 44′ 51″ R | 146.7479768° | 1.72″ |
| saturn | 8° Aries 08′ 09″ | 8.1387432° | 10.48″ |
| uranus | 2° Gemini 29′ 34″ R | 62.4931313° | 1.27″ |
| neptune | 1° Aries 39′ 58″ | 1.6630435° | 11.04″ |
| pluto | 4° Aquarius 10′ 46″ | 304.1799646° | 1.87″ |
