# Zodiac transits, Heru's natal chart and the live rising sign (2026-12-26)

## Readable zodiac wheel and live readout (2026-12-26, build 48e02dc)

Heru opened the Cosmos zodiac on his iPhone and said it looked boxed and crammed, and that he does not
know all the zodiac glyphs yet. Every picture below carries the clean stamp `LÉLU 48e02dc · main ·
production · built 2026-12-26 14:31Z` (clean checkout of main at `48e02dc`, no `+dirty`), phone
viewports 390x844 and 360x780, touch, software WebGL, no storage seeded (Heru's chart and Tampa from
the app defaults). Recipe: `scripts/astro/capture-zodiac-readable.mjs`.

| shot | what it shows |
|---|---|
| `zodiac-readable-wheel-390x844.png`, `zodiac-readable-wheel-360x780.png` | the wheel with every sign glyph and its whole sign name beneath it (all twelve), Earth, the constellation star figures, and coloured body dots at their true longitudes; live rising sign in the header |
| `zodiac-readable-live-390x844.png`, `zodiac-readable-live-360x780.png` | `LIVE SKY · Tampa, Florida, United States`, rising sign, Midheaven, and `PLANETS NOW` as one airy row per body with degree and sign name (e.g. `☉ Sun 4°49′ ♑ Capricorn H8`) |
| `zodiac-readable-natal-390x844.png`, `zodiac-readable-natal-360x780.png` | `NATAL CHART · HERU`: 1996-10-23 19:45 Miami, birth instant 23:45 UTC, Placidus houses, birth rising ♉ 20° Taurus 03′ 19″, Midheaven ♒ 6° Aquarius 20′ 23″, birth sky rows with sign names and natal houses |
| `zodiac-readable-detail-390x844.png`, `zodiac-readable-detail-360x780.png` | `SHOW HOUSE CUSPS AND TRANSITS` opened: all 12 Placidus cusps in two columns with sign names and the live transits to natal |
| `zodiac-readable-transits-390x844.png`, `zodiac-readable-transits-360x780.png` | the live transits to natal scrolled into view (8 aspects with orb and applying/separating) |
| `zodiac-readable-numbers-390x844.json`, `zodiac-readable-numbers-360x780.json` | every number and measurement from that run: stamp, label boxes, overlaps, clearances, page errors (0) |

Measured at both sizes: 12 sign labels found with both glyph and name whole (`♈Aries` … `♓Pisces`),
0 sign-label overlaps, 0 wheel-label overlaps of any kind (`overlaps: []`), 0 clipped text in the card,
12 house cusps and 8 transits rendered. Dock bottom vs workspace pill top: **545 vs 566** (390x844) and
**481 vs 502** (360x780); composer tops 664 and 600. Page errors: 0.

What changed: `ZodiacSky.tsx` puts each sign name under its glyph outside the ring in every build
(including lean), and hides secondary wheel text on phones (constellation names, star names, planet
glyph labels, ASC/MC/DSC/IC tags) while keeping the star figures, Earth, body dots and markers;
`zodiacView.ts` lifts the look-at so the wheel sits in the free band above the workspace pill;
`ZodiacTransitDock.tsx` removes the border and boxed grid, uses single-column rows with sign names,
hides house cusps/transits behind one button, and measures the pill and composer so the card stops
above them. No astronomy number, Earth, constellation, dial, Eagle Eye, pendant or vest was changed.

## Heru's natal chart and Tampa rising sign

These pictures carry the stamp `LÉLU 65fd198 · main · production · built 2026-12-26 03:31Z`: built with
`vite build` from a clean checkout of main at `65fd198b` (no tracked changes, branch `main`), served with
`vite preview`, phone viewports 390x844 and 360x780, touch input. Software WebGL; fonts Noto/DejaVu.
Recipe: `scripts/astro/capture-natal.mjs`. No storage is seeded: the page uses its own defaults, Heru's
birth data (23 Oct 1996, 19:45 Miami, EDT = 23:45 UT) and Tampa for the live rising sign.

| shot | what it shows |
|---|---|
| `heru-sky-rising-390x844.png`, `heru-sky-rising-360x780.png` | the whole zodiac ring: Earth inside it, the 13 real constellations at their true ecliptic places, every body at its true longitude, and the live rising sign for Tampa in the header |
| `heru-live-rising-390x844.png`, `heru-live-rising-360x780.png` | the live readout opened: `LIVE SKY · Tampa, Florida, United States`, rising sign to the arcsecond, Midheaven, ten transiting bodies with natal house (H) and retrograde marks, then the natal chart header |
| `heru-natal-390x844.png`, `heru-natal-360x780.png` | the natal chart: Heru, 1996-10-23 19:45 Miami, birth instant 23:45 UT, Placidus houses, birth rising 20° Taurus 03′ 19″, MC 6° Aquarius 20′, and the ten natal bodies with their houses |
| `heru-natal-houses-390x844.png`, `heru-natal-houses-360x780.png` | the twelve Placidus cusps and the live transits to his natal chart (aspect, orb, applying/separating) |
| `heru-numbers-390x844.json`, `heru-numbers-360x780.json` | every number the page showed in that run, the stamp, and page errors (zero) |
| `heru-chart-vs-swiss.json` | the computed chart against the Swiss Ephemeris, with errors in arcseconds |

### Accuracy of Heru's chart against the Swiss Ephemeris

Reference: Swiss Ephemeris 2.10 `swetest` (Moshier mode `-emos`, Placidus `P`) at 23.10.1996 23:45 UT for
Miami 25.7617°N 80.1918°W.

* **Ascendant: 20° Taurus 03′ 19″** (50.0553024°). Swiss Ephemeris: 50.0553088°. Error **0.023″**. Heru said
  Taurus: the calculation agrees, and 20° is well inside Taurus (not at an edge).
* Midheaven 6° Aquarius 20′ 23″; error 0.004″. All twelve Placidus cusps agree within 0.023″.
* Sun 0° Scorpio 50′ 52″ (H6), Moon 26° Pisces 59′ 26″ (H11), Mercury 24° Libra 51′ (H6), Venus 23° Virgo 22′
  (H5), Mars 26° Leo 27′ (H4), Jupiter 11° Capricorn 36′ (H8), Saturn 1° Aries 58′ R (H11), Uranus 0° Aquarius
  43′ (H9), Neptune 25° Capricorn 03′ (H9), Pluto 1° Sagittarius 46′ (H7). Worst body error against Swiss
  Moshier is Uranus at **7.8″**; every body is under 8″ (under an arcminute).
* Tampa live rising sign (Swiss Ephemeris at the same instants): 26 Dec 2026 00, 06, 12, 18 UT: Ascendant
  error 0.07–0.14″, Midheaven 0.09–0.10″. Shots show Tampa rising 8° Virgo (around 03:31 UT) and the sky
  turns to the next degree as the minutes pass; the card refreshes every 10 s.

## Earlier zodiac accuracy run (before Heru gave his data)

These older pictures carry the stamp `LÉLU 66eb77f · main · production · built 2026-12-26 01:35Z`, from a clean
checkout of main at `66eb77f0` before the defaults were added (`scripts/astro/capture-zodiac.mjs`). Their
observer was a **TEST place (Greenwich, 51.4779°N 0°)** written into storage by the capture script; that old
build had no default place or birth chart. The current build shows Heru's chart and Tampa by default.

| shot | what it shows |
|---|---|
| `zodiac-sky-390x844.png`, `zodiac-sky-360x780.png` | the ring, Earth, 13 constellations and true body longitudes on the test place |
| `zodiac-readout-*.png` | the card opened on the test place |
| `zodiac-birth-form-*.png` | the empty birth-data form before Heru's data existed |
| `zodiac-numbers-*.json` | the numbers the page showed in that older run |
| `page-vs-horizons.json` | those page numbers against JPL Horizons at the same instant |

### Earlier accuracy results (unchanged)

Positions are apparent geocentric ecliptic longitudes of date (the tropical zodiac), from `astronomy-engine`
(MIT, offline). Reference: NASA/JPL Horizons, DE441, quantity 31.

* 63 instants 1960-2060, every body: worst error **Moon 23.7″**, Neptune 17.9″, Venus 13.5″, Uranus 11.0″,
  Saturn 10.3″, Jupiter 7.0″, Pluto 5.7″, Mercury 5.0″, Mars 4.0″, Sun 1.8″. Goal was one arcminute (60″).
* The numbers the page displayed in the 390x844 shot (2026-12-26T01:36:23.291Z), against Horizons at the same
  instant: worst **11.04″**.
* Ascendant, Midheaven and Placidus cusps against the Swiss Ephemeris, 240 place-and-time cases: Ascendant
  0.36″, Midheaven 0.13″, cusps 0.36″.
* Rising-sign hour check: London, 26 Dec 2026, Aries reaches the eastern horizon at **11:40:32.96 UT** in both.
* Inside the polar circles Placidus does not exist; the card says so and uses Porphyry (8 of the 240 cases).

Not measured: Chiron, nodes and asteroids are not shown; true proper motion of the constellation stars is
ignored (under 1′ over a lifetime for the bright ones).

Page numbers at 390x844 against Horizons (earlier run):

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
